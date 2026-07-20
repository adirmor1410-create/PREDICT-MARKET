import { useEffect, useState } from 'react'

// Debounce a changing value (~250ms) so autocomplete doesn't fire per keystroke.
export default function useDebounce(value, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}
