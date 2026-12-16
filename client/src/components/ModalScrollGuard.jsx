import { useEffect } from 'react';

/**
 * Observa la presencia de cualquier modal (.ge-modal-backdrop) en el DOM
 * y bloquea el scroll del fondo manteniendo compensación por ancho de scrollbar.
 */
export default function ModalScrollGuard() {
  useEffect(() => {
    const syncBodyScrollLock = () => {
      const hasModal = document.querySelector('.ge-modal-backdrop') !== null;
      const rootEl = document.documentElement;
      const bodyEl = document.body;

      if (hasModal) {
        if (!rootEl.classList.contains('ge-modal-open')) {
          const scrollbarWidth = window.innerWidth - rootEl.clientWidth;
          rootEl.classList.add('ge-modal-open');
          bodyEl.classList.add('ge-modal-open');
          if (scrollbarWidth > 0) {
            bodyEl.style.paddingRight = `${scrollbarWidth}px`;
          }
        }
      } else {
        rootEl.classList.remove('ge-modal-open');
        bodyEl.classList.remove('ge-modal-open');
        bodyEl.style.paddingRight = '';
      }
    };

    syncBodyScrollLock();

    const observer = new MutationObserver(() => {
      syncBodyScrollLock();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      document.documentElement.classList.remove('ge-modal-open');
      document.body.classList.remove('ge-modal-open');
      document.body.style.paddingRight = '';
    };
  }, []);

  return null;
}
