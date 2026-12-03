/**
 * The open `Modal`s, in stacking order (last is frontmost).
 *
 * - Escape is handled only by the frontmost modal. Every instance listens to window keydown, so without
 *   this one Escape would close all stacked modals at once.
 * - Whether any modal is open is subscribable (`useSyncExternalStore`): the map canvas stops drawing
 *   frames while a modal covers it.
 */
const stack: string[] = [];
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export const modalStack = {
  push(id: string) {
    stack.push(id);
    notify();
  },
  remove(id: string) {
    const index = stack.lastIndexOf(id);
    if (index < 0) return;
    stack.splice(index, 1);
    notify();
  },
  isFrontmost(id: string) {
    return stack[stack.length - 1] === id;
  },
  isAnyOpen() {
    return stack.length > 0;
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
