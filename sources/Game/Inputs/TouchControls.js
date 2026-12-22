// On-screen driving buttons for touch screens (steer left/right, gas, brake/reverse, boost).
// Each button holds a "Touch.<name>" key down while pressed, so it drives the exact same
// actions as the keyboard (see the 'Touch.*' keys in Player.js).

export class TouchControls
{
    constructor(inputs)
    {
        this.inputs = inputs
        this.element = document.querySelector('.js-touch-controls')

        if(!this.element)
            return

        for(const button of this.element.querySelectorAll('[data-touch-key]'))
            this.setButton(button)
    }

    setButton(button)
    {
        const key = `Touch.${button.dataset.touchKey}`
        const pointers = new Set()

        const press = (event) =>
        {
            event.preventDefault()

            // Keep receiving this finger's events even if it slides off the button
            try { button.setPointerCapture(event.pointerId) } catch(error) {}

            if(pointers.size === 0)
            {
                this.inputs.updateMode(this.inputs.constructor.MODE_TOUCH)
                this.inputs.start(key)
                button.classList.add('is-pressed')
            }

            pointers.add(event.pointerId)
        }

        const release = (event) =>
        {
            if(!pointers.has(event.pointerId))
                return

            pointers.delete(event.pointerId)

            if(pointers.size === 0)
            {
                this.inputs.end(key)
                button.classList.remove('is-pressed')
            }
        }

        button.addEventListener('pointerdown', press)
        button.addEventListener('pointerup', release)
        button.addEventListener('pointercancel', release)
        button.addEventListener('lostpointercapture', release)

        // No long-press menu / text selection on the buttons
        button.addEventListener('contextmenu', (event) => event.preventDefault())
    }
}
