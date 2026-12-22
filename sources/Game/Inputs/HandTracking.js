import { Events } from '../Events.js'

// Version of the installed @mediapipe/tasks-vision package (injected by vite.config.js),
// so the WASM loaded from the CDN always matches the JS API bundled with the game
const MEDIAPIPE_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${__MEDIAPIPE_VERSION__}/wasm`

const ERROR_TEXTS = {
    NotAllowedError: 'Camera access denied',
    SecurityError: 'Camera access denied',
    NotFoundError: 'No camera found',
    OverconstrainedError: 'No camera found',
    NotReadableError: 'Camera is busy',
    NotSupportedError: 'Camera not supported',
}

const getErrorText = (error) =>
{
    // The camera API only exists on secure origins (HTTPS or localhost)
    if(!navigator.mediaDevices)
        return window.isSecureContext ? 'Camera not supported' : 'Camera requires HTTPS'

    return ERROR_TEXTS[error?.name] || 'Hand tracking unavailable'
}

export class HandTracking {
    constructor() {
        this.events = new Events()

        // State
        this.active = false
        this.enabled = false
        this.initialized = false
        this.status = 'idle' // idle, initializing, ready, tracking, error

        // Control values (output)
        this.steering = 0      // -1 (left) to 1 (right)
        this.accelerating = 0  // 0 to 1
        this.braking = 0       // 0 or 1
        this.boosting = 0      // 0 or 1

        // Hand detection data
        this.handsCount = 0
        this.landmarks = null

        // DOM elements
        this.toggleButton = document.querySelector('.js-hand-tracking-toggle')
        this.card = document.querySelector('.js-hand-tracking-card')
        this.closeButton = document.querySelector('.js-hand-tracking-close')
        this.video = document.querySelector('.js-hand-tracking-video')
        this.canvas = document.querySelector('.js-hand-tracking-canvas')
        this.statusElement = document.querySelector('.js-hand-tracking-status')
        this.statusIndicator = document.querySelector('.js-hand-tracking-status-indicator')
        this.cardBody = this.card ? this.card.querySelector('.card-body') : null
        
        // Control indicators
        this.accelFill = document.querySelector('.js-hand-tracking-accel')
        this.accelReverseFill = document.querySelector('.js-hand-tracking-accel-reverse')
        this.steeringLeftFill = document.querySelectorAll('.js-hand-tracking-steering[data-direction="left"]')[0]
        this.steeringRightFill = document.querySelectorAll('.js-hand-tracking-steering[data-direction="right"]')[0]
        this.brakeIndicator = document.querySelector('.js-hand-tracking-brake-indicator')
        this.boostIndicator = document.querySelector('.js-hand-tracking-boost-indicator')

        // MediaPipe (loaded on demand, the first time hand tracking is turned on)
        this.mediaPipe = null
        this.initPromise = null
        this.handLandmarker = null
        this.drawingUtils = null
        this.lastVideoTime = -1
        this.animationFrameId = null

        // Incremented on every enable/disable, so an enable() still waiting on the
        // network or the camera can tell it has been superseded and must back off
        this.attemptId = 0

        // Settings
        this.smoothing = 0.3
        this.deadZone = 0.15

        this.setEventListeners()
    }

    setEventListeners() {
        if (this.toggleButton) {
            this.toggleButton.addEventListener('click', () => this.toggle())
        }

        if (this.closeButton) {
            this.closeButton.addEventListener('click', () => this.disable())
        }
    }

    async toggle() {
        if (this.enabled)
            this.disable()
        else
            await this.enable()
    }

    async enable() {
        if (this.enabled) return

        this.enabled = true
        const attempt = ++this.attemptId
        const isCurrent = () => this.enabled && attempt === this.attemptId

        this.setStatus('initializing')

        // Show card
        if (this.card) this.card.classList.add('is-visible')
        if (this.toggleButton) this.toggleButton.classList.add('is-active')

        try {
            // Initialize MediaPipe if not done (shared promise, so quick toggles don't load it twice)
            if (!this.initialized) {
                if (!this.initPromise) {
                    this.initPromise = this.initMediaPipe().catch((error) => {
                        this.initPromise = null // Allow a retry on the next attempt
                        throw error
                    })
                }
                await this.initPromise
            }

            // Turned off (or toggled again) while MediaPipe was loading
            if (!isCurrent()) return

            // Start camera
            const started = await this.startCamera(isCurrent)
            if (!started || !isCurrent()) return

            this.setStatus('ready')
            this.startDetection()

            this.events.trigger('enabled')
        }
        catch (error) {
            console.error('Hand tracking initialization failed:', error)

            // Turned off in the meantime => nothing to report
            if (attempt !== this.attemptId) return

            // Release everything, but keep the card open so the player can see what went wrong
            this.disable({ keepCard: true })
            this.setStatus('error', getErrorText(error))
        }
    }

    disable({ keepCard = false } = {}) {
        if (!this.enabled) {
            // Already off: still close a card that was left open to show an error
            if (!keepCard && this.card) this.card.classList.remove('is-visible')
            return
        }

        this.enabled = false
        this.attemptId++
        this.active = false

        // Stop detection loop
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId)
            this.animationFrameId = null
        }

        // Stop camera
        if (this.video && this.video.srcObject) {
            const tracks = this.video.srcObject.getTracks()
            tracks.forEach(track => track.stop())
            this.video.srcObject = null
        }

        // Reset controls
        this.steering = 0
        this.accelerating = 0
        this.braking = 0
        this.boosting = 0
        this.handsCount = 0

        // Reset UI indicators
        this.updateUI()

        // Hide card
        if (this.card && !keepCard) this.card.classList.remove('is-visible')
        if (this.toggleButton) this.toggleButton.classList.remove('is-active')

        // Clear canvas
        if (this.canvas) {
            const ctx = this.canvas.getContext('2d')
            ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
        }

        this.setStatus('idle')
        this.events.trigger('disabled')
    }

    async initMediaPipe() {
        // Loaded on demand: MediaPipe is only needed once the player turns hand tracking on
        const { FilesetResolver, HandLandmarker, DrawingUtils } = await import('@mediapipe/tasks-vision')
        this.mediaPipe = { HandLandmarker, DrawingUtils }

        // Load WASM files (same version as the JS package)
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL)

        // Create hand landmarker
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
                delegate: 'GPU'
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
        })

        this.initialized = true
    }

    async startCamera(isCurrent = () => true) {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: 'user'
            }
        })

        // Hand tracking was turned off while waiting for the camera => release it right away
        // (otherwise the webcam would stay on with no way to turn it off)
        if (!isCurrent()) {
            stream.getTracks().forEach(track => track.stop())
            return false
        }

        this.video.srcObject = stream

        await new Promise((resolve) => {
            this.video.onloadedmetadata = () => resolve()
        })

        if (!isCurrent()) return false

        await this.video.play()

        // Set canvas size to match video
        this.canvas.width = this.video.videoWidth
        this.canvas.height = this.video.videoHeight

        // Initialize drawing utils
        const ctx = this.canvas.getContext('2d')
        this.drawingUtils = new this.mediaPipe.DrawingUtils(ctx)

        return true
    }

    startDetection() {
        const detect = () => {
            if (!this.enabled) return

            this.animationFrameId = requestAnimationFrame(detect)

            // Only process new frames
            if (this.video.currentTime === this.lastVideoTime) return
            this.lastVideoTime = this.video.currentTime

            // Run detection
            const results = this.handLandmarker.detectForVideo(this.video, performance.now())

            // Process results
            this.processResults(results)

            // Draw landmarks
            this.drawResults(results)
        }

        detect()
    }

    processResults(results) {
        const wasActive = this.active
        this.handsCount = results.landmarks.length
        this.active = this.handsCount > 0

        if (this.active) {
            this.setStatus('tracking')
            this.landmarks = results.landmarks

            // Get primary hand (first detected)
            const hand = results.landmarks[0]

            // Calculate controls from hand landmarks
            this.calculateControls(hand, results.handedness[0])

            // Two hands = boost
            this.boosting = this.handsCount >= 2 ? 1 : 0

            if (!wasActive) {
                this.events.trigger('handDetected')
            }
        }
        else {
            this.setStatus('ready')
            this.landmarks = null

            // Smoothly decay controls
            this.steering *= 0.9
            this.accelerating *= 0.9
            this.braking = 0
            this.boosting = 0

            if (wasActive) {
                this.events.trigger('handLost')
            }
        }

        this.events.trigger('handUpdate', [this])
    }

    calculateControls(landmarks, handedness) {
        // Landmark indices:
        // 0: WRIST
        // 4: THUMB_TIP
        // 8: INDEX_FINGER_TIP
        // 12: MIDDLE_FINGER_TIP
        // 16: RING_FINGER_TIP
        // 20: PINKY_TIP

        const wrist = landmarks[0]
        const indexTip = landmarks[8]
        const middleTip = landmarks[12]
        const thumbTip = landmarks[4]
        const pinkyTip = landmarks[20]
        const middleBase = landmarks[9] // MCP joint of middle finger

        // === STEERING ===
        // Based on wrist horizontal position (x: 0-1, where 0.5 is center)
        // Hand moving right = steer right, hand moving left = steer left
        let rawSteering = (wrist.x - 0.5) * 2 // -1 to 1

        // Apply dead zone
        if (Math.abs(rawSteering) < this.deadZone)
            rawSteering = 0
        else
            rawSteering = (rawSteering - Math.sign(rawSteering) * this.deadZone) / (1 - this.deadZone)

        // Clamp
        rawSteering = Math.max(-1, Math.min(1, rawSteering))

        // Smooth
        this.steering += (rawSteering - this.steering) * this.smoothing

        // === HAND OPENNESS (for acceleration/braking) ===
        // Calculate average distance from fingertips to wrist
        const fingertipDistances = [
            this.distance(indexTip, wrist),
            this.distance(middleTip, wrist),
            this.distance(thumbTip, wrist),
            this.distance(pinkyTip, wrist)
        ]
        const avgDistance = fingertipDistances.reduce((a, b) => a + b, 0) / fingertipDistances.length

        // Normalize - roughly 0.15 is closed fist, 0.4 is open palm
        const openness = Math.max(0, Math.min(1, (avgDistance - 0.15) / 0.25))

        // === HAND TILT (for forward/reverse) ===
        // Check if hand is tilted down (fingers pointing down = reverse)
        // When middle finger tip Y > wrist Y, fingers are pointing down (Y increases downward in image coords)
        const tiltAmount = middleTip.y - wrist.y // positive = fingers pointing down = reverse
        const isReversing = tiltAmount > 0.08 // threshold for reverse gesture

        // === ACCELERATION ===
        // Open palm = accelerate (forward or reverse based on tilt)
        let targetAccelerating = 0
        if (openness > 0.5) {
            const accelStrength = Math.pow((openness - 0.5) * 2, 1.5)
            if (isReversing) {
                targetAccelerating = -accelStrength // Negative = reverse
            } else {
                targetAccelerating = accelStrength // Positive = forward
            }
        }
        this.accelerating += (targetAccelerating - this.accelerating) * this.smoothing

        // === BRAKING ===
        // Closed fist = brake
        this.braking = openness < 0.3 ? 1 : 0
    }

    distance(p1, p2) {
        const dx = p1.x - p2.x
        const dy = p1.y - p2.y
        const dz = (p1.z || 0) - (p2.z || 0)
        return Math.sqrt(dx * dx + dy * dy + dz * dz)
    }

    drawResults(results) {
        const ctx = this.canvas.getContext('2d')
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)

        if (!results.landmarks.length) return

        // Draw each hand
        for (const landmarks of results.landmarks) {
            // Draw connections
            this.drawingUtils.drawConnectors(
                landmarks,
                this.mediaPipe.HandLandmarker.HAND_CONNECTIONS,
                { color: '#00FF88', lineWidth: 3 }
            )

            // Draw landmarks
            this.drawingUtils.drawLandmarks(
                landmarks,
                {
                    color: '#FF4488',
                    lineWidth: 1,
                    radius: 4
                }
            )
        }
    }

    setStatus(status, text = null) {
        this.status = status

        const statusTexts = {
            'idle': 'Hand Tracking Off',
            'initializing': 'Initializing...',
            'ready': 'Show your hand',
            'tracking': `Tracking (${this.handsCount} hand${this.handsCount > 1 ? 's' : ''})`,
            'error': 'Error - Check camera'
        }

        if (this.statusElement) {
            this.statusElement.textContent = text || statusTexts[status] || status
        }

        // Update card data attribute for styling
        if (this.card) {
            this.card.setAttribute('data-status', status)
        }

        // Update card body for tracking state
        if (this.cardBody) {
            if (status === 'tracking') {
                this.cardBody.classList.add('is-tracking')
            } else {
                this.cardBody.classList.remove('is-tracking')
            }
        }
    }

    update() {
        // Called each frame from Inputs.update()
        // Detection runs in its own animation frame loop
        
        // Update UI indicators
        this.updateUI()
    }

    updateUI() {
        if (!this.enabled) return

        // Update acceleration bar
        if (this.accelFill && this.accelReverseFill) {
            if (this.accelerating > 0) {
                // Forward
                this.accelFill.style.width = `${Math.abs(this.accelerating) * 50}%`
                this.accelReverseFill.style.width = '0%'
            } else if (this.accelerating < 0) {
                // Reverse
                this.accelFill.style.width = '0%'
                this.accelReverseFill.style.width = `${Math.abs(this.accelerating) * 50}%`
            } else {
                this.accelFill.style.width = '0%'
                this.accelReverseFill.style.width = '0%'
            }
        }

        // Update steering bar
        if (this.steeringLeftFill && this.steeringRightFill) {
            if (this.steering < 0) {
                // Left (inverted - show right fill)
                this.steeringLeftFill.style.width = '0%'
                this.steeringRightFill.style.width = `${Math.abs(this.steering) * 50}%`
            } else if (this.steering > 0) {
                // Right (inverted - show left fill)
                this.steeringLeftFill.style.width = `${Math.abs(this.steering) * 50}%`
                this.steeringRightFill.style.width = '0%'
            } else {
                this.steeringLeftFill.style.width = '0%'
                this.steeringRightFill.style.width = '0%'
            }
        }

        // Update brake indicator
        if (this.brakeIndicator) {
            if (this.braking > 0) {
                this.brakeIndicator.classList.add('is-active')
            } else {
                this.brakeIndicator.classList.remove('is-active')
            }
        }

        // Update boost indicator
        if (this.boostIndicator) {
            if (this.boosting > 0) {
                this.boostIndicator.classList.add('is-active')
            } else {
                this.boostIndicator.classList.remove('is-active')
            }
        }
    }
}
