import { useEffect } from 'react';

/**
 * Bloquea el scroll del documento de fondo cuando hay cualquier modal (.ge-modal-backdrop)
 * o drawer lateral abierto (.ge-drawer-backdrop / .ge-sidebar.open), tanto en desktop
 * como en dispositivos táctiles, manteniendo compensación por ancho de scrollbar.
 */
export default function ModalScrollGuard() {
  useEffect(() => {
    let isOverlayLocked = false;
    let touchStartY = 0;

    const getState = () => {
      const hasModal = document.querySelector('.ge-modal-backdrop') !== null;
      const hasDrawer = document.querySelector('.ge-drawer-backdrop, .ge-sidebar.open') !== null;
      return {
        hasModal,
        hasDrawer,
        hasOverlay: hasModal || hasDrawer,
      };
    };

    const syncBodyScrollLock = () => {
      const { hasModal, hasOverlay } = getState();
      const rootEl = document.documentElement;
      const bodyEl = document.body;

      rootEl.classList.toggle('ge-modal-open', hasModal);
      bodyEl.classList.toggle('ge-modal-open', hasModal);

      if (hasOverlay) {
        if (!isOverlayLocked) {
          const scrollbarWidth = window.innerWidth - rootEl.clientWidth;
          rootEl.classList.add('ge-scroll-locked');
          bodyEl.classList.add('ge-scroll-locked');
          if (scrollbarWidth > 0) {
            bodyEl.style.paddingRight = `${scrollbarWidth}px`;
          }
          isOverlayLocked = true;
        }
      } else if (isOverlayLocked || rootEl.classList.contains('ge-scroll-locked')) {
        rootEl.classList.remove('ge-scroll-locked');
        bodyEl.classList.remove('ge-scroll-locked');
        bodyEl.style.paddingRight = '';
        isOverlayLocked = false;
      }
    };

    const findScrollablePanel = (target) => {
      if (!(target instanceof Element)) return null;
      return target.closest('.ge-modal, .ge-sidebar.open');
    };

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length === 0) return;
      touchStartY = e.touches[0].clientY;
    };

    const preventBackgroundScroll = (e, deltaY) => {
      if (!getState().hasOverlay) return;

      const panel = findScrollablePanel(e.target);
      if (!panel) {
        e.preventDefault();
        return;
      }

      const maxScrollTop = panel.scrollHeight - panel.clientHeight;
      if (maxScrollTop <= 1) {
        e.preventDefault();
        return;
      }

      const atTop = panel.scrollTop <= 0 && deltaY < 0;
      const atBottom = panel.scrollTop >= maxScrollTop - 1 && deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    };

    const onWheel = (e) => {
      preventBackgroundScroll(e, e.deltaY);
    };

    const onTouchMove = (e) => {
      if (!e.touches || e.touches.length === 0) return;
      const currentY = e.touches[0].clientY;
      const deltaY = touchStartY - currentY;
      preventBackgroundScroll(e, deltaY);
    };

    syncBodyScrollLock();

    const observer = new MutationObserver(() => {
      syncBodyScrollLock();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      observer.disconnect();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      document.documentElement.classList.remove('ge-modal-open', 'ge-scroll-locked');
      document.body.classList.remove('ge-modal-open', 'ge-scroll-locked');
      document.body.style.paddingRight = '';
    };
  }, []);

  return null;
}
