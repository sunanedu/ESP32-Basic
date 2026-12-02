const { withMainActivity } = require('expo/config-plugins');

const activityDeclaration = /^class MainActivity : ReactActivity\(\) \{$/m;
const fullscreenMethod = `
  // HomeGuard fullscreen: a swipe at an edge can temporarily reveal Android system bars.
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus) return
    androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
    androidx.core.view.WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = true
      isAppearanceLightNavigationBars = true
      systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
    }
  }
`;

module.exports = config => withMainActivity(config, result => {
  const activity = result.modResults;
  if (activity.contents.includes('// HomeGuard fullscreen:')) return result;
  if (activity.language !== 'kt' || !activityDeclaration.test(activity.contents) || /override fun onWindowFocusChanged\(/.test(activity.contents)) {
    throw new Error('Review the HomeGuard fullscreen plugin for the current MainActivity template');
  }
  activity.contents = activity.contents.replace(activityDeclaration, declaration => `${declaration}\n${fullscreenMethod}`);
  return result;
});
