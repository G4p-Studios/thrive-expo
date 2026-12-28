package expo.modules.accessibilityfocus

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AccessibilityFocusModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AccessibilityFocus")

    View(AccessibilityFocusView::class) {
      Events("onAccessibilityFocus", "onAccessibilityBlur")
    }
  }
}
