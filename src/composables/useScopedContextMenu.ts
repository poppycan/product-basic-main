import { nextTick, onMounted, onUnmounted, ref, type Ref } from 'vue';

type Point = {
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function useScopedContextMenu(options: {
  rootRef: Ref<HTMLElement | null>;
  getMenuEl: () => HTMLElement | null;
  isOpen: () => boolean;
  padding?: number;
}) {
  const menuPosition = ref<Point>({ x: 0, y: 0 });
  const anchorLocal = ref<Point>({ x: 0, y: 0 });
  const padding = options.padding ?? 8;
  let resizeObserver: ResizeObserver | null = null;

  function placeByLocal(anchorX: number, anchorY: number) {
    const root = options.rootRef.value;
    if (!root) return;

    const menuEl = options.getMenuEl();
    const menuWidth = menuEl?.offsetWidth ?? 180;
    const menuHeight = menuEl?.offsetHeight ?? 180;

    const maxX = Math.max(root.clientWidth - menuWidth - padding, padding);
    const maxY = Math.max(root.clientHeight - menuHeight - padding, padding);

    menuPosition.value = {
      x: clamp(anchorX, padding, maxX),
      y: clamp(anchorY, padding, maxY),
    };
  }

  function openAtClientPoint(clientX: number, clientY: number) {
    const root = options.rootRef.value;
    if (!root) return;

    const rect = root.getBoundingClientRect();
    anchorLocal.value = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };

    void nextTick(() => {
      placeByLocal(anchorLocal.value.x, anchorLocal.value.y);
    });
  }

  function repositionIfOpen() {
    if (!options.isOpen()) return;
    void nextTick(() => {
      placeByLocal(anchorLocal.value.x, anchorLocal.value.y);
    });
  }

  onMounted(() => {
    window.addEventListener('resize', repositionIfOpen);
    window.addEventListener('scroll', repositionIfOpen, true);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        repositionIfOpen();
      });
      if (options.rootRef.value) resizeObserver.observe(options.rootRef.value);
    }
  });

  onUnmounted(() => {
    window.removeEventListener('resize', repositionIfOpen);
    window.removeEventListener('scroll', repositionIfOpen, true);
    resizeObserver?.disconnect();
    resizeObserver = null;
  });

  return {
    menuPosition,
    anchorLocal,
    openAtClientPoint,
    placeByLocal,
    repositionIfOpen,
  };
}