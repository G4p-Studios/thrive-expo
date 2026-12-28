import ExpoModulesCore

/**
 An accessibility element for content that can be taller than the screen, such
 as a long post in a timeline.

 VoiceOver can't move on from an element whose frame is taller than the visible
 area: the next swipe leaves the list for the tab bar. Making the element
 shorter fixes that, but leaves the rest of the content with nothing to touch.

 So this view covers all of its content, and only the frame it *reports* to
 VoiceOver is limited. That frame follows the scroll position, staying on
 whichever part of the content is on screen, so any visible part of a long post
 can be touched and the cursor never has to scroll back to the top to fit.

 The label, actions and double-tap come from React Native's own accessibility
 props, which every Expo view inherits.
 */
class VisibleAccessibilityFrameView: ExpoView {
  /// The most of the visible area one element may fill. Kept below 1 so that
  /// the frame always fits on screen with room to spare.
  private static let maxVisibleFraction: CGFloat = 0.8

  /// Below this height, the end of a post peeking in at the top of the screen
  /// counts as off screen. It is Apple's minimum touch target.
  private static let minVisibleHeight: CGFloat = 44

  override var accessibilityFrame: CGRect {
    get {
      guard let slice = reportedSlice() else {
        return super.accessibilityFrame
      }
      return UIAccessibility.convertToScreenCoordinates(slice, in: self)
    }
    set {
      super.accessibilityFrame = newValue
    }
  }

  /// The part of this view to report, in its own coordinates, or nil when the
  /// view is short enough to be reported whole.
  private func reportedSlice() -> CGRect? {
    guard let scrollView = enclosingScrollView() else { return nil }

    let visible = visibleArea(of: scrollView)
    let maxHeight = visible.height * Self.maxVisibleFraction
    guard maxHeight > 0, bounds.height > maxHeight else { return nil }

    // The top is on screen or still to come: report the start of the content,
    // which VoiceOver scrolls into view when it arrives here by swiping.
    if visible.minY <= 0 {
      return slice(from: 0, height: maxHeight)
    }

    // Scrolled past the top: report what is on screen now, so that landing
    // here doesn't scroll the list back up.
    let remaining = bounds.height - visible.minY
    if remaining >= Self.minVisibleHeight {
      return slice(from: visible.minY, height: min(remaining, maxHeight))
    }

    // Scrolled past entirely: report the end, the nearest part to the screen,
    // for when VoiceOver swipes backwards onto it.
    return slice(from: bounds.height - maxHeight, height: maxHeight)
  }

  private func slice(from y: CGFloat, height: CGFloat) -> CGRect {
    return CGRect(x: 0, y: y, width: bounds.width, height: height)
  }

  /// The part of the scroll view not covered by the header or tab bar, in this
  /// view's coordinates. Lists that don't adjust their content insets still
  /// have the bars in their safe area, so take whichever is larger.
  private func visibleArea(of scrollView: UIScrollView) -> CGRect {
    let adjusted = scrollView.adjustedContentInset
    let safeArea = scrollView.safeAreaInsets
    let insets = UIEdgeInsets(
      top: max(adjusted.top, safeArea.top),
      left: 0,
      bottom: max(adjusted.bottom, safeArea.bottom),
      right: 0
    )
    return convert(scrollView.bounds.inset(by: insets), from: scrollView)
  }

  private func enclosingScrollView() -> UIScrollView? {
    var ancestor = superview
    while let view = ancestor {
      if let scrollView = view as? UIScrollView { return scrollView }
      ancestor = view.superview
    }
    return nil
  }
}
