import { useEffect, useRef } from 'react'

export function useOpsAbort(onAbort: () => void) {
  const handlerRef = useRef(onAbort)
  handlerRef.current = onAbort

  useEffect(() => {
    if (!window.cleaner?.onOpsAborted) return
    return window.cleaner.onOpsAborted(() => handlerRef.current())
  }, [])
}

export function isStopMessage(text: string) {
  return text.includes('操作已停止') || text.includes('操作已强制停止') || text.includes('已停止')
}
