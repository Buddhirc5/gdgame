// Safe wrapper around localStorage.
// localStorage can be unavailable: blocked site data, some privacy modes, sandboxed iframes...
// Accessing it then throws, which used to crash the game during startup.
// In that case values are kept in memory for the current session instead.

const memory = new Map()

let local = null
try
{
    local = window.localStorage

    // Reading can work while writing still fails, so test both
    const testKey = '__storage_test__'
    local.setItem(testKey, testKey)
    local.removeItem(testKey)
}
catch(error)
{
    local = null
}

export const storage = {
    isPersistent: local !== null,

    getItem(key)
    {
        if(local)
        {
            try
            {
                return local.getItem(key)
            }
            catch(error) {}
        }

        return memory.has(key) ? memory.get(key) : null
    },

    setItem(key, value)
    {
        if(local)
        {
            try
            {
                local.setItem(key, value)
                return
            }
            catch(error) {} // Quota exceeded, etc.
        }

        memory.set(key, String(value))
    },

    removeItem(key)
    {
        memory.delete(key)

        if(local)
        {
            try
            {
                local.removeItem(key)
            }
            catch(error) {}
        }
    }
}
