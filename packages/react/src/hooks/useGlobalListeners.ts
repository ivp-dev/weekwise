import { useEffect, useMemo, useState } from "react";

export default function useGlobalListeners(): GlobalListeners {
  const [globalListeners] = useState(() => ({
    current: new Map<GeneralEventListener, ListenerMetadata>(),
  }));

  const { addGlobalListener, removeGlobalListener, removeAllGlobalListeners } = useMemo(() => {
    function addGlobalListener(
      target: EventTarget,
      type: string,
      listener: GeneralEventListener,
      options?: boolean | AddEventListenerOptions
    ) {
      const fn =
        typeof options !== "boolean" && options?.once
          ? (event: Event) => {
              globalListeners.current.delete(listener);
              Reflect.apply(listener, target, [event]);
            }
          : listener;

      // the wrapper, so that removeGlobalListener takes off what was added
      target.addEventListener(type, fn, options);
      globalListeners.current.set(listener, { type, target, fn, options });
    }
    function removeGlobalListener(
      target: EventTarget,
      type: string,
      listener: GeneralEventListener,
      options?: boolean | EventListenerOptions
    ) {
      const fn = globalListeners.current.get(listener)?.fn || listener;
      target.removeEventListener(type, fn, options);
      globalListeners.current.delete(listener);
    }

    function removeAllGlobalListeners() {
      globalListeners.current.forEach(({ target, type, options }, listener) => {
        removeGlobalListener(target, type, listener, options);
      });
    }

    return { addGlobalListener, removeGlobalListener, removeAllGlobalListeners };
  }, [globalListeners]);

  useEffect(() => {
    return removeAllGlobalListeners;
  }, [removeAllGlobalListeners]);

  return {
    addGlobalListener,
    removeGlobalListener,
    removeAllGlobalListeners,
  };
}

interface GlobalListeners {
  addGlobalListener<K extends keyof DocumentEventMap>(
    el: EventTarget,
    type: K,
    listener: (this: Document, ev: DocumentEventMap[K]) => unknown,
    options?: boolean | AddEventListenerOptions
  ): void;
  addGlobalListener(
    el: EventTarget,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions
  ): void;
  removeGlobalListener<K extends keyof DocumentEventMap>(
    el: EventTarget,
    type: K,
    listener: (this: Document, ev: DocumentEventMap[K]) => unknown,
    options?: boolean | EventListenerOptions
  ): void;
  removeGlobalListener(
    el: EventTarget,
    type: string,
    listener: EventListener,
    options?: boolean | EventListenerOptions
  ): void;
  removeAllGlobalListeners(): void;
}

type ListenerMetadata = {
  type: string;
  target: EventTarget;
  options: boolean | AddEventListenerOptions | undefined;
  fn: GeneralEventListener;
};

type GeneralEventListener =
  EventListener | (<K extends keyof DocumentEventMap>(this: Document, ev: DocumentEventMap[K]) => unknown);
