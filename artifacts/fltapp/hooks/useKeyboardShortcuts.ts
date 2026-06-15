import { useEffect } from 'react';
import { Platform } from 'react-native';

export interface KeyboardShortcutHandlers {
  /** Move selection to the previous item (ArrowUp / k). */
  onMoveUp?: () => void;
  /** Move selection to the next item (ArrowDown / j). */
  onMoveDown?: () => void;
  /** Open / activate the current selection (Enter). */
  onOpen?: () => void;
  /** Clear selection or exit the current mode (Escape). */
  onClear?: () => void;
  /** Focus the search field ("/"). */
  onFocusSearch?: () => void;
}

/**
 * Web-only keyboard shortcuts for the tablet master-detail layout. Attaches a
 * best-effort `document` keydown listener — this fires for hardware keyboards in
 * the browser preview and on web builds.
 *
 * NATIVE iPad LIMITATION: React Native iOS exposes no general document-level key
 * event stream, so hardware-keyboard shortcuts are not delivered to JS in a
 * native build. On native this hook is a no-op; the on-screen toolbar (search,
 * filter chips, select mode) remains the supported input path there.
 *
 * Typing into an input/textarea suppresses navigation keys so the shortcuts never
 * fight the search field; Escape still fires so the field can be blurred/cleared.
 */
export function useKeyboardShortcuts(
  handlers: KeyboardShortcutHandlers,
  enabled: boolean = true
): void {
  useEffect(() => {
    if (!enabled) return;
    if (Platform.OS !== 'web') return;
    if (typeof document === 'undefined') return;

    const isEditable = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || el.isContentEditable === true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const editing = isEditable(e.target);

      if (e.key === 'Escape') {
        if (handlers.onClear) {
          handlers.onClear();
        }
        return;
      }

      // Never hijack typing inside the search field (except Escape, handled above).
      if (editing) return;

      switch (e.key) {
        case 'ArrowUp':
        case 'k':
          if (handlers.onMoveUp) {
            e.preventDefault();
            handlers.onMoveUp();
          }
          break;
        case 'ArrowDown':
        case 'j':
          if (handlers.onMoveDown) {
            e.preventDefault();
            handlers.onMoveDown();
          }
          break;
        case 'Enter':
          if (handlers.onOpen) {
            e.preventDefault();
            handlers.onOpen();
          }
          break;
        case '/':
          if (handlers.onFocusSearch) {
            e.preventDefault();
            handlers.onFocusSearch();
          }
          break;
        default:
          break;
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled, handlers]);
}
