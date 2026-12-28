package expo.modules.accessibilityfocus

import android.content.Context
import android.view.View
import android.view.accessibility.AccessibilityEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * A transparent wrapper that reports when TalkBack focus enters or leaves its
 * subtree.
 *
 * React Native exposes no accessibility-focus event of its own — only
 * onAccessibilityAction, onAccessibilityEscape and onAccessibilityTap — so this
 * exists to let JavaScript react the moment focus lands on a post, rather than
 * after its label has been read out.
 *
 * A child asking to send an accessibility event passes through its parents
 * first, so overriding [onRequestSendAccessibilityEvent] catches focus landing
 * anywhere inside without having to attach a delegate to every descendant.
 */
class AccessibilityFocusView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {

  private val onAccessibilityFocus by EventDispatcher<Unit>()
  private val onAccessibilityBlur by EventDispatcher<Unit>()

  /** Tracks focus so blur fires exactly once when focus moves away. */
  private var isFocused = false

  override fun onRequestSendAccessibilityEvent(
    child: View,
    event: AccessibilityEvent
  ): Boolean {
    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED -> {
        if (!isFocused) {
          isFocused = true
          onAccessibilityFocus(Unit)
        }
      }
      AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED -> {
        if (isFocused) {
          isFocused = false
          onAccessibilityBlur(Unit)
        }
      }
    }

    // Always pass the event on. Swallowing it would break TalkBack itself.
    return super.onRequestSendAccessibilityEvent(child, event)
  }

  /**
   * The wrapper itself can also take focus if a caller marks it focusable, so
   * handle its own events for completeness.
   */
  override fun sendAccessibilityEvent(eventType: Int) {
    when (eventType) {
      AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED -> {
        if (!isFocused) {
          isFocused = true
          onAccessibilityFocus(Unit)
        }
      }
      AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED -> {
        if (isFocused) {
          isFocused = false
          onAccessibilityBlur(Unit)
        }
      }
    }

    super.sendAccessibilityEvent(eventType)
  }
}
