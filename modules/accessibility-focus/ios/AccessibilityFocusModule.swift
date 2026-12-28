import ExpoModulesCore

public class AccessibilityFocusModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AccessibilityFocus")

    View(AccessibilityFocusView.self) {
      Events("onAccessibilityFocus", "onAccessibilityBlur")
    }

    // JavaScript finds this one by its class name.
    View(VisibleAccessibilityFrameView.self) {}
  }
}
