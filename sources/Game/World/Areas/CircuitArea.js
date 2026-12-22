import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { lerp, segmentCircleIntersection } from '../../utilities/maths.js'
import { InteractivePoints } from '../../InteractivePoints.js'
import gsap from 'gsap'
import { Player } from '../../Player.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { add, color, float, Fn, max, mix, normalGeometry, objectPosition, PI, positionGeometry, positionWorld, rotateUV, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { alea } from 'seedrandom'
import { InputFlag } from '../../InputFlag.js'
import { Area } from './Area.js'
import { timeToRaceString, timeToReadableString } from '../../utilities/time.js'
import { storage } from '../../utilities/storage.js'

export class CircuitArea extends Area
{
    static STATE_PENDING = 1
    static STATE_STARTING = 2
    static STATE_RUNNING = 3
    static STATE_ENDING = 4

    constructor(model)
    {
        super(model)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🛞 Circuit',
                expanded: false,
            })
        }

        this.state = CircuitArea.STATE_PENDING

        this.setSounds()
        this.setStartPosition()
        this.setStartingLights()
        this.setTimer()
        this.setCheckpoints()
        this.setResetObjects()
        this.setObstacles()
        this.setRoad()
        this.setRails()
        this.setInteractivePoint()
        this.setStartAnimation()
        this.setRespawn()
        this.setBounds()
        this.setAirDancers()
        this.setBanners()
        this.setData() // Initialize local scores first
        this.setMenu()
        this.setEndModal()
        this.setLeaderboard()
        this.setResetTime()
        this.setPodium()
        this.setAchievement()

        this.game.materials.getFromName('circuitBrand').map.minFilter = THREE.LinearFilter
        this.game.materials.getFromName('circuitBrand').map.magFilter = THREE.LinearFilter
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.countdown1 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.countdown2 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.checkpoint = this.game.audio.register({
            path: 'sounds/circuit/checkpoint/Win Score 1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1,
            onPlay: (item, reachedCount) =>
            {
                item.rate = 1 + (reachedCount - 1) * 0.06
            }
        })

        this.sounds.finish = this.game.audio.register({
            path: 'sounds/circuit/finish/Big Win Fanfare 2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.applause = this.game.audio.register({
            path: 'sounds/circuit/applause/huge win.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })
    }

    setStartPosition()
    {
        const baseStart = this.references.items.get('start')[0]

        this.startPosition = {}
        this.startPosition.position = baseStart.position.clone()
        this.startPosition.rotation = baseStart.rotation.y
    }

    setStartingLights()
    {
        this.startingLights = {}
        this.startingLights.mesh = this.references.items.get('startingLights')[0]
        this.startingLights.mesh.visible = false
        this.startingLights.redMaterial = this.game.materials.getFromName('emissiveOrangeRadialGradient')
        this.startingLights.greenMaterial = this.game.materials.getFromName('emissiveGreenRadialGradient')
        this.startingLights.baseZ = this.startingLights.mesh.position.z

        // this.startingLights.mesh.visible = true
        // this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.03
        // this.startingLights.mesh.material = this.startingLights.greenMaterial
        
        this.startingLights.reset = () =>
        {
            this.startingLights.mesh.visible = false
            this.startingLights.mesh.material = this.startingLights.redMaterial
        }
    }

    setTimer()
    {
        this.timer = {}

        this.timer.visible = true
        this.timer.startTime = 0
        this.timer.elapsedTime = 0
        this.timer.running = false
        this.timer.group = this.references.items.get('timer')[0]
        this.timer.group.rotation.y = Math.PI * 0.1
        this.timer.group.visible = false
        this.timer.defaultPosition = this.timer.group.position.clone()

        // Digits
        {
            this.timer.digits = {}
            this.timer.digits.ratio = 6
            this.timer.digits.height = 32
            this.timer.digits.width = 32 * 6
            
            // Canvas
            const font = `700 ${this.timer.digits.height}px "Nunito"`

            const canvas = document.createElement('canvas')
            canvas.style.position = 'fixed'
            canvas.style.zIndex = 999
            canvas.style.top = 0
            canvas.style.left = 0
            // document.body.append(canvas)

            const context = canvas.getContext('2d')
            context.font = font

            canvas.width = this.timer.digits.height * this.timer.digits.ratio
            canvas.height = this.timer.digits.height

            context.fillStyle = '#000000'
            context.fillRect(0, 0, canvas.width, canvas.height)

            context.font = font
            context.fillStyle = '#ffffff'
            context.textAlign = 'center'
            context.textBaseline = 'middle'
            context.fillText('00:00:000', this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)
            this.timer.digits.context = context

            // Texture
            const texture = new THREE.Texture(canvas)
            texture.minFilter = THREE.LinearFilter
            texture.magFilter = THREE.LinearFilter
            texture.generateMipmaps = false

            this.timer.digits.texture = texture

            // Digits
            const geometry = new THREE.PlaneGeometry(this.timer.digits.ratio, 1)
            const material = new THREE.MeshBasicNodeMaterial({
                alphaMap: this.timer.digits.texture,
                alphaTest: 0.5
            })
            const mesh = new THREE.Mesh(geometry, material)
            mesh.scale.setScalar(0.5)
            this.timer.group.add(mesh)
        }

        // Write
        this.timer.write = (text) =>
        {
            this.timer.digits.context.fillStyle = '#000000'
            this.timer.digits.context.fillRect(0, 0, this.timer.digits.width, this.timer.digits.height)
            
            this.timer.digits.context.fillStyle = '#ffffff'
            this.timer.digits.context.fillText(text, this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)

            this.timer.digits.texture.needsUpdate = true
        }

        // Show
        this.timer.show = () =>
        {
            this.timer.visible = true

            this.timer.write('00:00:000')

            this.timer.group.position.copy(this.game.player.position)
            this.timer.group.position.y = 2.5
            this.timer.group.scale.setScalar(1)

            this.timer.group.visible = true
        }

        // Hide
        this.timer.hide = () =>
        {
            const value = { scale: 1 }

            gsap.to(
                value,
                {
                    scale: 0,
                    duration: 1,
                    ease: 'back.in(2)',
                    onUpdate: () =>
                    {
                        this.timer.group.scale.setScalar(value.scale)
                    },
                    // onComplete: () =>
                    // {
                    //     this.timer.group.visible = false
                    // }
                }
            )
            
            this.timer.visible = false
        }

        // Start
        this.timer.start = () =>
        {
            this.timer.running = true

            this.timer.startTime = this.game.ticker.elapsed
        }

        // End
        this.timer.end = () =>
        {
            this.timer.running = false
            this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime

            const formatedTime = timeToRaceString(this.timer.elapsedTime)
            this.timer.write(formatedTime)

            // End modal
            this.endModal.timeElement.textContent = formatedTime
        }

        // Update
        this.timer.update = () =>
        {
            // Group > Follow car
            const target = new THREE.Vector3()

            if(this.state === CircuitArea.STATE_PENDING)
            {
                target.x = this.timer.defaultPosition.x
                target.y = 2.5
                target.z = this.timer.defaultPosition.z
            }
            else
            {
                target.x = this.game.player.position.x - 2
                target.y = 2.5
                target.z = this.game.player.position.z + 1
            }
            
            this.timer.group.position.lerp(target, this.game.ticker.deltaScaled * 5)
            // this.timer.group.position.z = this.game.player.position2.y

            // Digits
            if(this.timer.running)
            {
                this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime
                this.timer.write(timeToRaceString(this.timer.elapsedTime))
            }
        }
    }

    setCheckpoints()
    {
        this.checkpoints = {}
        this.checkpoints.items = []
        this.checkpoints.count = 0
        this.checkpoints.checkRadius = 2
        this.checkpoints.target = null
        this.checkpoints.last = null
        this.checkpoints.reachedCount = 0
        this.checkpoints.timings = []

        // Create checkpoints
        const baseCheckpoints = this.references.items.get('checkpoints').sort((a, b) => a.name.localeCompare(b.name))

        let i = 0
        for(const baseCheckpoint of baseCheckpoints)
        {
            const checkpoint = {}

            baseCheckpoint.rotation.reorder('YXZ')
            baseCheckpoint.visible = false

            checkpoint.index = i
            checkpoint.position = baseCheckpoint.position.clone()
            checkpoint.rotation = baseCheckpoint.rotation.y
            checkpoint.scale = baseCheckpoint.scale.x * 0.5
            
            // Respawn position
            checkpoint.respawnPosition = baseCheckpoint.position.clone()
            const direction = new THREE.Vector2(3, 0)
            direction.rotateAround(new THREE.Vector2(), checkpoint.rotation)
            checkpoint.respawnPosition.x += direction.y
            checkpoint.respawnPosition.y = 4
            checkpoint.respawnPosition.z += direction.x

            // Center
            checkpoint.center = new THREE.Vector2(checkpoint.position.x, checkpoint.position.z)

            // Segment
            checkpoint.a = new THREE.Vector2(checkpoint.position.x - checkpoint.scale, checkpoint.position.z)
            checkpoint.b = new THREE.Vector2(checkpoint.position.x + checkpoint.scale, baseCheckpoint.position.z)

            checkpoint.a.rotateAround(checkpoint.center, - checkpoint.rotation)
            checkpoint.b.rotateAround(checkpoint.center, - checkpoint.rotation)

            // // Helpers
            // const helperA = new THREE.Mesh(
            //     new THREE.CylinderGeometry(0.1, 0.1, 2, 8, 1),
            //     new THREE.MeshBasicNodeMaterial({ color: 'yellow', wireframe: true })
            // )
            // helperA.position.x = checkpoint.a.x
            // helperA.position.z = checkpoint.a.y
            // this.game.scene.add(helperA)

            // const helperB = new THREE.Mesh(
            //     new THREE.CylinderGeometry(0.1, 0.1, 2, 8, 1),
            //     new THREE.MeshBasicNodeMaterial({ color: 'yellow', wireframe: true })
            // )
            // helperB.position.x = checkpoint.b.x
            // helperB.position.z = checkpoint.b.y
            // this.game.scene.add(helperB)

            // Set target
            checkpoint.setTarget = () =>
            {
                this.checkpoints.target = checkpoint

                // Mesh
                this.checkpoints.doorTarget.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorTarget.mesh.visible = true
                this.checkpoints.doorTarget.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorTarget.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorTarget.mesh.scale.x = checkpoint.scale
            }

            // Reach
            checkpoint.reach = () =>
            {
                // Not target
                if(checkpoint !== this.checkpoints.target)
                    return

                // Confetti
                if(this.game.world.confetti)
                {
                    this.game.world.confetti.pop(new THREE.Vector3(checkpoint.a.x, 0, checkpoint.a.y))
                    this.game.world.confetti.pop(new THREE.Vector3(checkpoint.b.x, 0, checkpoint.b.y))
                }

                // Mesh
                this.checkpoints.doorReached.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorReached.mesh.visible = true
                this.checkpoints.doorReached.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorReached.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorReached.mesh.scale.x = checkpoint.scale
                
                // Update reach count and last
                this.checkpoints.last = checkpoint
                this.checkpoints.reachedCount++

                // Sound
                this.sounds.checkpoint.play(this.checkpoints.reachedCount)

                // Timings
                this.checkpoints.timings.push(Math.round(this.timer.elapsedTime * 1000))

                // Final checkpoint (start line)
                if(this.checkpoints.reachedCount === this.checkpoints.count + 2)
                {
                    this.finish()
                }

                // Next checkpoint
                else
                {
                    const newTarget = this.checkpoints.items[this.checkpoints.reachedCount % (this.checkpoints.count + 1)]
                    newTarget.setTarget()
                }
                
                // No more target
                this.checkpoints.target
            }

            this.checkpoints.count = this.checkpoints.items.length

            // Save
            this.checkpoints.items.push(checkpoint)

            i++
        }

        // Checkpoint doors
        const doorIntensity = uniform(2)
        const doorOutputColor = Fn(([doorColor, doorScale]) =>
        {
            const baseUv = uv()

            const squaredUV = baseUv.toVar()
            squaredUV.y.subAssign(this.game.ticker.elapsedScaledUniform.mul(0.2))
            squaredUV.mulAssign(vec2(
                doorScale,
                1
            ).mul(2))

            const stripes = squaredUV.x.add(squaredUV.y).fract().step(0.5)

            const alpha = baseUv.y.oneMinus().mul(stripes)

            return vec4(doorColor.mul(doorIntensity), alpha)
        })

        const doorGeometry = new THREE.PlaneGeometry(2, 2)

        {
            this.checkpoints.doorTarget = {}
            this.checkpoints.doorTarget.scaleUniform = uniform(2)
            this.checkpoints.doorTarget.color = uniform(color('#32ffc1'))

            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorTarget.color, this.checkpoints.doorTarget.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorTarget.mesh = mesh
        }

        {
            this.checkpoints.doorReached = {}
            this.checkpoints.doorReached.scaleUniform = uniform(2)
            this.checkpoints.doorReached.color = uniform(color('#cbff62'))
            
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorReached.color, this.checkpoints.doorReached.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorReached.mesh = mesh
        }

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({ title: 'checkpoints' })
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorTarget.color.value, 'targetColor')
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorReached.color.value, 'reachedColor')
            
            debugPanel.addBinding(doorIntensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 })
        }
    }

    setResetObjects()
    {
        this.resetObjects = {}
        this.resetObjects.items = []

        const baseObjects = this.references.items.get('objects')

        for(const baseObject of baseObjects)
        {

            this.resetObjects.items.push(baseObject.userData.object)
        }

        this.resetObjects.reset = () =>
        {
            for(const object of this.resetObjects.items)
                this.game.objects.resetObject(object)
        }
    }

    setObstacles()
    {
        this.obstacles = {}
        this.obstacles.items = []
        
        const baseObstacles = this.references.items.get('obstacles')

        let i = 0
        for(const baseObstacle of baseObstacles)
        {
            const obstacle = {}
            obstacle.object = baseObstacle.userData.object
            obstacle.osciliationOffset = - i * 1
            obstacle.basePosition = obstacle.object.visual.object3D.position.clone()

            this.obstacles.items.push(obstacle)

            i++
        }
    }
 
    setRoad()
    {
        this.roadBody = this.references.items.get('road')[0].userData.object.physical.body
        this.roadBody.setEnabled(false)
    }
    
    setRails()
    {
        this.rails = {}
        
        const railsMesh = this.references.items.get('rails')[0]
        railsMesh.material = railsMesh.material.clone()
        railsMesh.material.side = THREE.DoubleSide

        this.rails.object = railsMesh.userData.object
        
        this.rails.activate = () =>
        {
            this.game.objects.enable(this.rails.object)
        }
        
        this.rails.deactivate = () =>
        {
            this.game.objects.disable(this.rails.object)
        }

        this.rails.deactivate()
    }

    setInteractivePoint()
    {
        this.interactivePoint = this.game.interactivePoints.create(
            this.references.items.get('interactivePoint')[0].position,
            'Start race!',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                // Sound
                const sound = this.game.audio.groups.get('click')
                if(sound)
                    sound.play(true)

                this.restart()
            },
            () =>
            {
                this.game.inputs.interactiveButtons.addItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            }
        )
    }

    setStartAnimation()
    {
        this.startAnimation = {}
        this.startAnimation.timeline = gsap.timeline({ paused: true })
        this.startAnimation.interDuration = 2
        this.startAnimation.endCallback = null

        this.startAnimation.timeline.add(() =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.visible = true
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.01
        })
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.02
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.03
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown2.play()
            this.startingLights.mesh.material = this.startingLights.greenMaterial

            if(typeof this.startAnimation.endCallback === 'function')
                this.startAnimation.endCallback()
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
        }))

        this.startAnimation.start = (endCallback) =>
        {
            this.startAnimation.endCallback = endCallback
            this.startAnimation.timeline.seek(0)
            this.startAnimation.timeline.play()
        }
    }

    setRespawn()
    {
        this.game.inputs.addActions([
            { name: 'circuitRespawn', categories: [ 'racing' ], keys: [ 'Keyboard.KeyR', 'Gamepad.select' ] },
        ])

        // Reset
        this.game.inputs.events.on('circuitRespawn', (action) =>
        {
            if(action.active)
                this.respawn()
        })
    }

    respawn()
    {
        if(this.state !== CircuitArea.STATE_RUNNING)
            return

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Respawn position and rotation
        const position = new THREE.Vector3()
        let rotation = 0

        if(this.checkpoints.last)
        {
            position.copy(this.checkpoints.last.respawnPosition)
            rotation = this.checkpoints.last.rotation + Math.PI * 0.5
        }
        else
        {
            position.copy(this.startPosition.position)
            rotation = this.startPosition.rotation
        }
    
        this.game.overlay.show(() =>
        {
            // Player > Unlock
            gsap.delayedCall(2, () =>
            {
                this.game.player.state = Player.STATE_DEFAULT
            })

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                position,
                rotation
            )
            
            this.game.overlay.hide()
        })
    }

    setBounds()
    {
        this.bounds = {}
        this.bounds.threshold = 0
        this.bounds.isOut = false
    }

    setAirDancers()
    {
        const baseAirDancers = this.references.items.get('airDancers')
        const height = 5
        const colorNode = uniform(color('#d684ff'))

        const material = baseAirDancers[0].material.clone()

        const rotation = float(0).toVarying()
        const intensity = float(0).toVarying()
        
        material.positionNode = Fn(() =>
        {
            const newPosition = positionGeometry.toVar()

            const localTime = this.game.ticker.elapsedScaledUniform

            intensity.assign(
                localTime
                    .mul(0.34)
                    .sub(positionGeometry.y.div(height * 2))
                    .fract()
                    .sub(0.5)
                    .mul(2)
                    .abs()
            )

            const heightFade = positionGeometry.y.div(height)

            const rotation1 = sin(localTime.mul(0.678)).mul(0.7)
            const rotation2 = sin(localTime.mul(1.4)).mul(0.35)
            const rotation3 = sin(localTime.mul(2.4)).mul(0.2)
            rotation.assign(add(rotation1, rotation2, rotation3).mul(heightFade).mul(intensity).mul(this.game.wind.strength.remap(0, 1, 0.25, 1)))

            const rotationCenter = vec2(0, 0)
            newPosition.xy.assign(rotateUV(newPosition.xy, rotation, rotationCenter))
            
            return newPosition
        })()

        material.normalNode = Fn(() =>
        {
            const newNormalGeometry = normalGeometry.toVar()
            newNormalGeometry.xy.assign(rotateUV(newNormalGeometry.xy, rotation, vec2(0)))
            return newNormalGeometry
        })()

        // material.outputNode = Fn(() =>
        // {
        //     return vec4(vec3(intensity), 1)
        // })()

        for(const baseAirDancer of baseAirDancers)
        {
            baseAirDancer.material = material
        }

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({ title: 'airDancers' })
            this.game.debug.addThreeColorBinding(debugPanel, colorNode.value, 'color')
            
            // debugPanel.addBinding(doorIntensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 })
        }
    }

    setBanners()
    {
        this.banners = this.references.items.get('banners')
        
        // Creative animated banners to replace Three.js flags
        // Create colorful gradient materials with animated patterns
        const bannerColors = [
            { primary: '#FF6B6B', secondary: '#4ECDC4' }, // Coral to Teal
            { primary: '#A855F7', secondary: '#EC4899' }, // Purple to Pink
            { primary: '#F59E0B', secondary: '#EF4444' }, // Amber to Red
        ]
        
        let colorIndex = 0
        for(const banner of this.banners)
        {
            const colors = bannerColors[colorIndex % bannerColors.length]
            
            // Create animated gradient material for each banner
            const bannerMaterial = banner.material.clone()
            
            const baseOutput = bannerMaterial.outputNode
            
            bannerMaterial.outputNode = Fn(() =>
            {
                const baseUv = uv()
                const time = this.game.ticker.elapsedScaledUniform
                
                // Animated wave pattern
                const wave = sin(baseUv.y.mul(10).add(time.mul(2))).mul(0.5).add(0.5)
                
                // Gradient from primary to secondary color
                const primaryColor = color(colors.primary)
                const secondaryColor = color(colors.secondary)
                
                // Mix based on UV and animated wave
                const gradientMix = baseUv.y.add(wave.mul(0.3))
                const bannerColor = mix(primaryColor, secondaryColor, gradientMix)
                
                // Add shimmer effect
                const shimmer = sin(baseUv.x.mul(20).add(baseUv.y.mul(10)).add(time.mul(5))).mul(0.1).add(0.9)
                
                return vec4(bannerColor.mul(shimmer).mul(1.2), float(1))
            })()
            
            banner.material = bannerMaterial
            
            colorIndex++
        }
    }

    setLeaderboard()
    {
        this.leaderboard = {}
        this.leaderboard.maxTime = 0
        this.leaderboard.scores = null
        const resolution = 512

        // Optional video for the screen: set VITE_CIRCUIT_VIDEO_URL (e.g. a short MP4 placed in static/)
        // Without it (or if it fails to load), the screen shows the local leaderboard
        let videoUrl = import.meta.env.VITE_CIRCUIT_VIDEO_URL || null
        this.leaderboard.videoMode = videoUrl !== null // Toggle between video and leaderboard display

        // Create video element for the display (nothing is downloaded until the circuit is on screen)
        const video = document.createElement('video')
        video.crossOrigin = 'anonymous'
        video.loop = true
        video.muted = true
        video.playsInline = true
        video.preload = 'none'
        
        // Store video reference
        this.leaderboard.video = video
        
        // Create video texture
        const videoTexture = new THREE.VideoTexture(video)
        videoTexture.minFilter = THREE.LinearFilter
        videoTexture.magFilter = THREE.LinearFilter
        videoTexture.colorSpace = THREE.SRGBColorSpace
        videoTexture.generateMipmaps = false
        
        this.leaderboard.videoTexture = videoTexture

        // Canvas for fallback/text overlay
        const font = `700 ${resolution / 14}px "Nunito"`

        const canvas = document.createElement('canvas')
        canvas.style.position = 'fixed'
        canvas.style.zIndex = 999
        canvas.style.top = 0
        canvas.style.left = 0
        // document.body.append(canvas)

        const context = canvas.getContext('2d')
        context.font = font

        canvas.width = resolution
        canvas.height = resolution

        // Texture
        const textTexture = new THREE.Texture(canvas)
        textTexture.minFilter = THREE.LinearFilter
        textTexture.magFilter = THREE.LinearFilter
        textTexture.colorSpace = THREE.SRGBColorSpace
        textTexture.generateMipmaps = false

        // Create material with video display
        const material = new MeshDefaultMaterial({
            colorNode: color('#463F35'),
            hasWater: false,
        })
        
        const baseOutput = material.outputNode
        const videoModeUniform = uniform(this.leaderboard.videoMode ? 1 : 0) // 1 = video mode, 0 = leaderboard mode
        this.leaderboard.videoModeUniform = videoModeUniform
        
        material.outputNode = Fn(() =>
        {
            const baseUv = uv(1)
            
            // Video content
            const videoColor = texture(videoTexture, baseUv)
            
            // Text/leaderboard content
            const textContent = texture(textTexture, baseUv)
            
            // Mix between video and text based on mode
            const displayColor = mix(
                mix(baseOutput.rgb, textContent.rgb.mul(1.3), textContent.a),
                videoColor.rgb.mul(1.2),
                videoModeUniform
            )
            
            // Add subtle scanline effect for retro TV look
            const scanline = sin(baseUv.y.mul(resolution).mul(2)).mul(0.03).add(0.97)
            
            // Add vignette effect
            const vignette = float(1).sub(baseUv.sub(0.5).length().mul(0.5))
            
            return vec4(displayColor.mul(scanline).mul(vignette), baseOutput.a)
        })()

        const mesh = this.references.items.get('leaderboard')[0]
        mesh.material = material

        // Video playback: only while the circuit is on screen
        let isOnScreen = false
        let waitingForInteraction = false

        const startVideo = () =>
        {
            if(!this.leaderboard.videoMode || !isOnScreen || !videoUrl)
                return

            // Start downloading only now
            if(video.getAttribute('src') !== videoUrl)
                video.src = videoUrl

            video.play().catch(() =>
            {
                // Couldn't load => the 'error' listener below switches to the leaderboard
                if(video.error || waitingForInteraction)
                    return

                // Autoplay prevented => retry on the next user interaction
                waitingForInteraction = true
                const handleInteraction = () =>
                {
                    waitingForInteraction = false
                    document.removeEventListener('click', handleInteraction)
                    document.removeEventListener('touchstart', handleInteraction)
                    startVideo()
                }
                document.addEventListener('click', handleInteraction)
                document.addEventListener('touchstart', handleInteraction)
            })
        }

        const stopVideo = () =>
        {
            if(!video.paused)
                video.pause()
        }

        // Video can't be loaded => show the leaderboard instead
        video.addEventListener('error', () =>
        {
            if(!video.getAttribute('src'))
                return

            console.warn(`Circuit screen: couldn't load video "${videoUrl}", showing the leaderboard instead`)
            this.leaderboard.videoMode = false
            videoModeUniform.value = 0
        })

        this.events.on('frustumIn', () =>
        {
            isOnScreen = true
            startVideo()
        })

        this.events.on('frustumOut', () =>
        {
            isOnScreen = false
            stopVideo()
        })

        // Method to set custom video URL
        this.leaderboard.setVideoUrl = (url) =>
        {
            videoUrl = url
            this.leaderboard.videoMode = true
            videoModeUniform.value = 1
            startVideo()
        }
        
        // Toggle between video and leaderboard mode (video mode needs a video URL)
        this.leaderboard.toggleMode = () =>
        {
            this.leaderboard.videoMode = !this.leaderboard.videoMode && videoUrl !== null
            videoModeUniform.value = this.leaderboard.videoMode ? 1 : 0

            if(this.leaderboard.videoMode)
                startVideo()
            else
                stopVideo()
        }

        const columsSettings = [
            { align: 'right', x: resolution * 0.125 },
            { x: resolution * 0.19},
            { align: 'center', x: resolution * 0.43},
            { align: 'left', x: resolution * 0.725 },
        ]
        const interline = resolution / 12

        const loadedFlags = new Map()
        const flagsWidth = 54
        const flagsHeight = 36
        this.leaderboard.update = (scores = null) =>
        {
            const draw = () =>
            {
                // Clear
                context.clearRect(0, 0, canvas.width, canvas.height)

                if(scores === null)
                {
                    context.font = font
                    context.fillStyle = '#ff87a2'
                    context.textBaseline = 'middle'
                    context.textAlign = 'center'
                    context.fillText('OFFLINE', resolution * 0.5, resolution * 0.5)
                }
                else if(scores.length === 0)
                {
                    context.font = font
                    context.fillStyle = '#ffffff'
                    context.textBaseline = 'middle'
                    context.textAlign = 'center'
                    context.fillText('NO SCORE YET', resolution * 0.5, resolution * 0.5)
                }
                else
                {
                    context.font = font
                    context.fillStyle = '#ffffff'
                    context.textBaseline = 'middle'

                    let rank = 1
                    for(const score of scores)
                    {
                        context.textAlign = columsSettings[0].align
                        context.fillText(rank, columsSettings[0].x, (rank + 0.5) * interline)

                        const image = loadedFlags.get(score[1])

                        if(image)
                            context.drawImage(
                                image,
                                columsSettings[1].x,
                                (rank + 0.4) * interline - flagsHeight / 2,
                                flagsWidth,
                                flagsHeight
                            )

                        context.textAlign = columsSettings[2].align
                        context.fillText(score[0], columsSettings[2].x, (rank + 0.5) * interline)

                        context.textAlign = columsSettings[2].align
                        context.fillText(timeToRaceString(score[2] / 1000), columsSettings[3].x, (rank + 0.5) * interline)

                        rank++
                    }
                }
                textTexture.needsUpdate = true
            }
            const testFlagsLoaded = () =>
            {
                if(flagsToLoad === 0)
                    draw()
            }

            let flagsToLoad = 0

            this.leaderboard.maxTime = 0
            this.leaderboard.scores = scores

            if(scores)
            {
                for(const score of scores)
                {
                    const countryCode = score[1]
                    if(countryCode)
                    {                    
                        const country = this.menu.inputFlag.countries.get(countryCode)

                        if(country)
                        {
                            if(!loadedFlags.has(countryCode))
                            {
                                const image = new Image()
                                image.onload = () =>
                                {
                                    flagsToLoad--
                                    testFlagsLoaded()
                                }
                                image.src = country.imageUrl

                                loadedFlags.set(countryCode, image)

                                flagsToLoad++
                            }
                        }
                    }

                    if(score[2] > this.leaderboard.maxTime)
                        this.leaderboard.maxTime = score[2]
                }
            }

            testFlagsLoaded()
        }

        // Show this browser's best times (scores are stored locally, there's no server)
        this.leaderboard.fromLocalScores = (scores) => scores.map((score) => [ score.tag || 'YOU', null, score.time ])
        this.leaderboard.update(this.leaderboard.fromLocalScores(this.localScores.load()))
        // this.leaderboard.update([
        //     [ 'BRU', '00:25:150' ],
        //     [ 'TTU', '00:27:153' ],
        //     [ 'ORS', '00:27:002' ],
        //     [ 'BAB', '00:29:193' ],
        //     [ 'YOH', '00:30:159' ],
        //     [ 'PUH', '00:37:103' ],
        //     [ 'WWW', '00:40:253' ],
        //     [ 'PWT', '00:41:315' ],
        //     [ 'PRT', '00:45:035' ],
        //     [ 'BOO', '00:49:531' ],
        // ])
    }

    setResetTime()
    {
        this.resetTime = {}
        this.resetTime.isActive = false
        this.resetTime.interval = null
        this.resetTime.resetTime = null
        this.resetTime.lastTimeToReset = null
        this.resetTime.finalFormatedTime = null
        this.resetTime.lastTimeDrawn = null

        const width = 128
        const height = 32

        // Canvas
        const font = `700 ${height / 1.75}px "Nunito"`

        const canvas = document.createElement('canvas')
        canvas.style.position = 'fixed'
        canvas.style.zIndex = 999
        canvas.style.top = 0
        canvas.style.left = 0
        // document.body.append(canvas)

        const context = canvas.getContext('2d')
        context.font = font

        canvas.width = width
        canvas.height = height

        // Texture
        const textTexture = new THREE.Texture(canvas)
        textTexture.minFilter = THREE.LinearFilter
        textTexture.magFilter = THREE.LinearFilter
        textTexture.generateMipmaps = false

        // Material
        const material = new MeshDefaultMaterial({
            colorNode: color('#463F35'),
            hasWater: false,
        })
        
        const baseOutput = material.outputNode
        
        material.outputNode = Fn(() =>
        {
            const text = texture(textTexture, uv(1)).r
            return vec4(
                mix(
                    baseOutput.rgb,
                    color('#ffffff').mul(1.3),
                    text
                ),
                baseOutput.a
            )
        })()

        const mesh = this.references.items.get('leaderboardReset')[0]
        mesh.material = material

        this.resetTime.activate = (resetTime = 0) =>
        {
            this.resetTime.isActive = true
            this.resetTime.resetTime = resetTime

            this.resetTime.interval = setInterval(this.resetTime.tryDraw, 1000)
            this.resetTime.tryDraw()
        }

        this.resetTime.deactivate = () =>
        {
            this.resetTime.isActive = true
            this.resetTime.lastTimeDrawn = null
            clearInterval(this.resetTime.interval)
            this.resetTime.draw(null)
        }

        const dayDuration = 24 * 60 * 60 * 1000

        this.resetTime.tryDraw = () =>
        {
            const timeToReset = dayDuration - (Date.now() - this.resetTime.resetTime) % dayDuration

            const formatedTime = timeToReadableString(timeToReset / 1000, true, true, false)

            if(formatedTime !== this.resetTime.lastTimeDrawn)
            {
                this.resetTime.lastTimeDrawn = formatedTime

                this.resetTime.finalFormatedTime = formatedTime === '' ? 'now' : `in ${formatedTime}`
                this.resetTime.draw(this.resetTime.finalFormatedTime)

                if(this.menu.instance.isOpen)
                    this.menu.resetTimeElement.textContent = this.resetTime.finalFormatedTime
            }

            this.resetTime.lastTimeToReset = timeToReset
        }

        this.resetTime.draw = (text = null) =>
        {
            // Clear
            context.fillStyle = '#000000'
            context.fillRect(0, 0, canvas.width, canvas.height)

            // Draw text
            if(text !== null)
            {
                context.fillStyle = '#ffffff'
                context.textAlign = 'center'
                context.textBaseline = 'middle'
                context.font = font
                context.fillText(text, canvas.width * 0.5, canvas.height * 0.5)
            }

            textTexture.needsUpdate = true
        }
    }

    setPodium()
    {
        this.podium = {}
        this.podium.object = this.references.items.get('podium')[0].userData.object
        this.podium.confettiPositionA = this.references.items.get('podiumConfettiA')[0].position.clone()
        this.podium.confettiPositionB = this.references.items.get('podiumConfettiB')[0].position.clone()
        const respawn = this.game.respawns.getByName('circuit')
        this.podium.viewFocusPosition = respawn.position.clone()
        this.podium.viewFocusPosition.x -= 4
        this.podium.viewFocusPosition.y = 0
        this.podium.viewFocusPosition.z -= 3
        this.podium.confettiIndex = 0
        
        this.podium.popConfetti = () =>
        {
            if(!this.game.world.confetti)
                return
            
            this.game.world.confetti.pop(this.podium.confettiIndex % 2 === 0 ? this.podium.confettiPositionA : this.podium.confettiPositionB)
            this.podium.confettiIndex++
            
            if(!this.game.view.focusPoint.isTracking)
            {
                gsap.delayedCall(2 + Math.random() * 3, () =>
                {
                    this.podium.popConfetti()
                })
            }
        }

        this.podium.show = () =>
        {
            // Object
            this.game.objects.enable(this.podium.object)

            // View
            this.game.view.focusPoint.isTracking = false
            this.game.view.focusPoint.position.copy(this.podium.viewFocusPosition)

            // Confetti
            this.podium.popConfetti()
        }
        
        this.podium.hide = () =>
        {
            // Object
            this.game.objects.disable(this.podium.object)
        }

        this.podium.hide()
    }

    setMenu()
    {
        this.menu = {}
        this.menu.instance = this.game.menu.items.get('circuit')
        this.menu.resetTimeElement = this.menu.instance.contentElement.querySelector('.js-reset-time')
        this.menu.leaderboardContainerElement = this.menu.instance.contentElement.querySelector('.js-leaderboard-container')
        this.menu.leaderboardElement = this.menu.leaderboardContainerElement.querySelector('.js-leaderboard tbody')
        this.menu.racingButtons = this.menu.instance.contentElement.querySelector('.js-racing-buttons')
        this.menu.leaderboardNeedsUpdate = false

        this.menu.instance.events.on('open', () =>
        {
            // Always load and display local scores when menu opens
            const scores = this.localScores ? this.localScores.load() : []
            this.menu.updateLeaderboard(scores)
        })

        this.menu.updateLeaderboard = (scores = null) =>
        {
            // Menu not open => Set flag
            if(!this.menu.instance.isOpen)
            {
                this.menu.leaderboardNeedsUpdate = scores
            }

            // Menu open => Update content
            else
            {
                let html = ''
                let rank = 1
                
                if(scores && scores.length > 0)
                {
                    for(const score of scores)
                    {
                        html += /* html */`
                            <tr>
                                <td>${rank}</td>
                                <td>${score.tag || 'YOU'}</td>
                                <td>${timeToRaceString(score.time / 1000)}</td>
                            </tr>
                        `

                        rank++
                    }
                }

                this.menu.leaderboardElement.innerHTML = html

                if(scores && scores.length)
                    this.menu.leaderboardContainerElement.classList.remove('has-no-score')
                else
                    this.menu.leaderboardContainerElement.classList.add('has-no-score')

                this.menu.leaderboardNeedsUpdate = false
            }
        }
        
        // Restart button
        const restartElement = this.menu.instance.contentElement.querySelector('.js-button-restart')
        restartElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.menu.close()
        })

        // End button
        const endElement = this.menu.instance.contentElement.querySelector('.js-button-end')
        endElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            if(this.state === CircuitArea.STATE_RUNNING || this.state === CircuitArea.STATE_STARTING)
                this.finish(true)
            
            this.game.menu.close()
        })

        // Controls button
        const controlsElement = this.menu.instance.contentElement.querySelector('.js-button-controls')
        controlsElement.addEventListener('click', (event) =>
        {
            event.preventDefault()
            
            this.game.menu.open('controls')
        })

        // Reset time
        this.menu.instance.events.on('open', () =>
        {
            if(this.resetTime.finalFormatedTime)
                this.menu.resetTimeElement.textContent = this.resetTime.finalFormatedTime
        })
    }

    setEndModal()
    {
        this.endModal = {}
        this.endModal.instance = this.game.modals.items.get('circuit-end')
        this.endModal.timeElement = this.endModal.instance.element.querySelector('.js-time')
        
        // Restart button
        const restartElement = this.endModal.instance.element.querySelector('.js-button-restart')
        restartElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.modals.close()
        })

        this.menu.inputGroup = this.endModal.instance.element.querySelector('.js-input-group')
        this.menu.input = this.menu.inputGroup.querySelector('.js-input')

        const sanatize = (text = '', trim = false, limit = false, stripNonLetter = false, toUpper = false) =>
        {
            let sanatized = text
            if(trim)
                sanatized = sanatized.trim()

            if(stripNonLetter)
                sanatized = sanatized.replace(/[^a-z]/gi, '')
            
            if(limit)
                sanatized = sanatized.substring(0, 3)

            if(toUpper)
                sanatized = sanatized.toUpperCase()

            return sanatized
        }

        const submit = () =>
        {
            const sanatized = sanatize(this.menu.input.value, true, true, true, true)
            
            // Save score locally (no server needed)
            if(sanatized.length === 3)
            {
                // Add to local scores
                const scores = this.localScores.add(this.timer.elapsedTime, sanatized)
                
                // Update leaderboard displays (menu and circuit screen)
                this.menu.updateLeaderboard(scores)
                this.leaderboard.update(this.leaderboard.fromLocalScores(scores))

                // Achievement
                this.game.achievements.setProgress('circuitLeaderboard', 1)

                // Close modal
                this.game.modals.close()
            }
        }

        const updateGroup = () =>
        {
            // Always allow submission if tag is 3 characters (no server check)
            if(this.menu.input.value.length === 3)
                this.menu.inputGroup.classList.add('is-valide')
            else
                this.menu.inputGroup.classList.remove('is-valide')
        }

        this.menu.input.addEventListener('input', () =>
        {
            const sanatized = sanatize(this.menu.input.value, false, true, true, true)
            this.menu.input.value = sanatized
            updateGroup()
        })

        this.menu.inputGroup.addEventListener('submit', (event) =>
        {
            event.preventDefault()

            submit()
        })

        this.menu.instance.events.on('closed', () =>
        {
            this.menu.input.value = ''
            updateGroup()
            this.menu.inputFlag.close()
        })

        /**
         * Flag
         */
        this.menu.inputFlag = new InputFlag(this.menu.inputGroup.querySelector('.js-input-flag'))
    }

    restart()
    {
        if(this.state === CircuitArea.STATE_STARTING)
            return

        // Area frustum
        this.frustum.alwaysVisible = true

        // Timer
        this.timer.end()
            
        // State
        this.state = CircuitArea.STATE_STARTING

        // Interactive point
        this.interactivePoint.hide()

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Inputs filters
        this.game.inputs.filters.clear()
        this.game.inputs.filters.add('racing')

        // Overlay > Show
        this.game.overlay.show(() =>
        {
            // Menu buttons
            this.menu.racingButtons.classList.add('is-active')

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                this.startPosition.position,
                this.startPosition.rotation
            )

            // Deactivate terrain physics
            if(this.game.world.floor)
                this.game.world.floor.physical.body.setEnabled(false)
            
            // Activate road physics (better collision)
            this.roadBody.setEnabled(true)

            // Starting lights
            this.startingLights.reset()

            // Checkpoints
            this.checkpoints.doorReached.mesh.visible = false
            this.checkpoints.doorTarget.mesh.visible = false

            this.checkpoints.items[0].setTarget()

            this.checkpoints.reachedCount = 0
            this.checkpoints.last = null

            this.checkpoints.timings = []

            // Objects
            this.resetObjects.reset()

            // Crates (all crates in the world?)
            this.game.world.explosiveCrates.reset()

            // Weather
            this.game.weather.override.start(
                {
                    humidity: 0,
                    electricField: 0,
                    clouds: 0,
                    wind: 0
                },
                0
            )
    
            // Day cycles
            this.game.dayCycles.override.start(
                {
                    progress: 0.85,
                    fogNearRatio: 0.65,
                    fogFarRatio: 1.25
                },
                0
            )

            // Timer
            this.timer.show()

            // Rails
            this.rails.activate()

            // Podium => Hide
            this.podium.hide()

            // Overlay > Hide
            this.game.overlay.hide(() =>
            {
                // State
                this.state = CircuitArea.STATE_RUNNING

                // Start animation
                this.startAnimation.start(() =>
                {
                    // Player > Unlock
                    this.game.player.state = Player.STATE_DEFAULT

                    this.timer.start()
                })

            })
        })
    }

    setData()
    {
        // Local score storage - no server needed
        this.localScores = {}
        this.localScores.load = () =>
        {
            const stored = storage.getItem('circuitScores')
            if(stored)
            {
                try {
                    return JSON.parse(stored)
                } catch(e) {
                    return []
                }
            }
            return []
        }
        
        this.localScores.save = (scores) =>
        {
            // Keep only top 10 scores
            const topScores = scores.slice(0, 10)
            storage.setItem('circuitScores', JSON.stringify(topScores))
        }
        
        this.localScores.add = (time, tag = 'YOU') =>
        {
            const scores = this.localScores.load()
            const newScore = {
                tag: tag,
                time: Math.round(time * 1000), // Convert to milliseconds
                date: Date.now()
            }
            
            scores.push(newScore)
            // Sort by time (fastest first)
            scores.sort((a, b) => a.time - b.time)
            // Keep top 10
            scores.splice(10)
            
            this.localScores.save(scores)
            return scores
        }
        
        // Don't update leaderboard here - menu isn't initialized yet
        // It will be loaded when menu opens (handled in setMenu)
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'circuit')
        })
    }

    finish(forced = false)
    {
        // Not running
        if(this.state !== CircuitArea.STATE_RUNNING)
            return
            
        // State
        this.state = CircuitArea.STATE_ENDING
        
        // Timer
        this.timer.end()
        if(forced)
            this.timer.hide()

        // Checkpoints
        this.checkpoints.target = null
        this.checkpoints.doorTarget.mesh.visible = false

        // Sound
        if(!forced)
        {
            this.sounds.finish.play()
        }

        gsap.delayedCall(forced ? 1 : 4, () =>
        {
            // Overlay > Show
            this.game.overlay.show(() =>
            {
                // State
                this.state = CircuitArea.STATE_PENDING

                // Area frustum
                this.frustum.alwaysVisible = false

                // Menu buttons
                this.menu.racingButtons.classList.remove('is-active')

                // Interactive point
                this.interactivePoint.show()

                // Inputs filters
                this.game.inputs.filters.clear()
                this.game.inputs.filters.add('wandering')
                
                // Update physical vehicle
                const respawn = this.game.respawns.getByName('circuit')
                this.game.physicalVehicle.moveTo(respawn.position, respawn.rotation)

                // Activate terrain physics
                if(this.game.world.floor)
                    this.game.world.floor.physical.body.setEnabled(true)
                
                // Deactivate road physics
                this.roadBody.setEnabled(false)
        
                // Weather and day cycles
                this.game.weather.override.end(0)
                this.game.dayCycles.override.end(0)

                // Checkpoints
                this.checkpoints.doorReached.mesh.visible = false
                this.checkpoints.doorTarget.mesh.visible = false

                // Starting lights
                this.startingLights.reset()

                // Rails
                this.rails.deactivate()
                
                // Crates (all crates in the world?)
                this.game.world.explosiveCrates.reset()

                // Podium => Show
                if(!forced)
                    this.podium.show()

                // Achievement
                if(!forced)
                {
                    this.game.achievements.setProgress('circuitFinish', 1)

                    if(this.timer.elapsedTime < 30)
                        this.game.achievements.setProgress('circuitFinishFast', 1)
                }

                // Sound
                if(!forced)
                {
                    gsap.delayedCall(2, () =>
                    {
                        this.sounds.applause.play()
                    })
                }

                // Show end modal with score (always available - no server needed)
                if(!forced)
                {
                    gsap.delayedCall(1, () =>
                    {
                        // Check if this is a top 10 time
                        const scores = this.localScores.load()
                        const timeMs = this.timer.elapsedTime * 1000
                        const isTop10 = scores.length < 10 || timeMs < (scores[scores.length - 1]?.time || Infinity)
                        
                        if(isTop10)
                            this.endModal.instance.element.classList.add('is-top-10')
                        else
                            this.endModal.instance.element.classList.remove('is-top-10')
                        
                        this.game.modals.open('circuit-end')
                    })
                }

                // Overlay > Hide
                this.game.overlay.hide(() =>
                {
                    // State
                    this.state = CircuitArea.STATE_PENDING
                })
            })
        })
    }

    update()
    {
        if(this.state === CircuitArea.STATE_RUNNING)
        {
            // Checkpoints
            for(const checkpoint of this.checkpoints.items)
            {
                const intersections = segmentCircleIntersection(
                    checkpoint.a.x,
                    checkpoint.a.y,
                    checkpoint.b.x,
                    checkpoint.b.y,
                    this.game.player.position2.x,
                    this.game.player.position2.y,
                    this.checkpoints.checkRadius
                )

                if(intersections.length)
                    checkpoint.reach()
            }

            // Obstacles
            for(const obstacle of this.obstacles.items)
            {
                const newPosition = obstacle.basePosition.clone()
                const osciliation = Math.sin(this.timer.elapsedTime * 1.25 + obstacle.osciliationOffset) * 5
                newPosition.z += osciliation
                
                obstacle.object.physical.body.setNextKinematicTranslation(newPosition)
                obstacle.object.needsUpdate = true
            }

            // If out of bounds
            if(this.game.player.position.y < this.bounds.threshold)
            {
                if(!this.bounds.isOut)
                {
                    this.bounds.isOut = true
                    this.respawn()
                }
            }
            else
            {
                this.bounds.isOut = false
            }
        }

        // Banners
        let i = 0
        for(const banner of this.banners)
        {
            const time = this.game.wind.localTime.value * 10 + i * 0.5
            const rotation = Math.sin(time) + Math.sin(time * 2.34) * 0.5 + Math.sin(time * 3.45) * 0.25
            banner.rotation.y = 0.5 + rotation * 0.5

            i++
        }

        // Timer
        this.timer.update()
    }
}