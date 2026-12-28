import ExpoModulesCore

/**
 A transparent wrapper that reports when VoiceOver focus enters or leaves its
 subtree.

 React Native exposes no accessibility-focus event of its own — only
 `onAccessibilityAction`, `onAccessibilityEscape` and `onAccessibilityTap` —
 so this exists to let JavaScript react the moment focus lands on a post,
 rather than after its label has been read out.

 On iOS the system posts `UIAccessibility.elementFocusedNotification` whenever
 the focused element changes, carrying that element in its userInfo. Checking
 whether that element sits inside this view is what turns a global notification
 into a per-view event.
 */
class AccessibilityFocusView: ExpoView {
  let onAccessibilityFocus = EventDispatcher()
  let onAccessibilityBlur = EventDispatcher()

  /// Tracks focus so blur fires exactly once when focus moves away.
  private var hasAccessibilityFocus = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    // Purely a reporting wrapper: it must not intercept touches, alter layout,
    // or become an accessibility element in its own right, or it would swallow
    // the focus it is meant to observe.
    backgroundColor = .clear
    isAccessibilityElement = false

    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleFocusChange(_:)),
      name: UIAccessibility.elementFocusedNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  @objc
  private func handleFocusChange(_ notification: Notification) {
    let focused = notification.userInfo?[UIAccessibility.focusedElementUserInfoKey]
    let nowFocused = containsElement(focused)

    guard nowFocused != hasAccessibilityFocus else { return }
    hasAccessibilityFocus = nowFocused

    // The notification arrives on the main thread already, but dispatching the
    // event is cheap insurance against being called from anywhere else.
    if nowFocused {
      onAccessibilityFocus()
    } else {
      onAccessibilityBlur()
    }
  }

  /// Whether the focused element is this view or anything nested inside it.
  private func containsElement(_ element: Any?) -> Bool {
    guard let view = element as? UIView else {
      // VoiceOver can focus non-view accessibility elements. Those expose their
      // container, which is the only link back to the view hierarchy.
      if let container = (element as? UIAccessibilityElement)?.accessibilityContainer as? UIView {
        return container.isDescendant(of: self)
      }
      return false
    }

    return view.isDescendant(of: self)
  }
}
