import os
import unittest

from playwright.sync_api import sync_playwright, expect


class BrowserCompatibility(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        engine = os.environ.get('LIGHTBEAN_BROWSER', 'chromium')
        cls.browser = getattr(cls.playwright, engine).launch(headless=True)
        cls.base_url = os.environ.get('LIGHTBEAN_TEST_URL', 'http://127.0.0.1:5174')

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        self.page = self.context.new_page()
        self.errors = []
        self.shader_errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.on('console', lambda message: self.shader_errors.append(message.text)
                     if message.type == 'error' and 'Shader Error' in message.text else None)

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.shader_errors, [], 'all scene materials must compile on the active graphics path')

    def open_game(self, script=None, query=''):
        if script:
            self.page.add_init_script(script)
        self.page.goto(f'{self.base_url}/game.html{query}')
        self.page.wait_for_load_state('networkidle')

    def assert_playable(self):
        expect(self.page.locator('#loading')).to_have_count(0, timeout=20000)
        self.page.locator('#start-wave').click()
        expect(self.page.locator('#start-label')).to_have_text('守护进行中')
        self.assertEqual(self.errors, [])

    def test_touch_device_can_start_battle(self):
        self.open_game()
        self.assert_playable()

    def test_scenery_closeups_preserve_weather_and_battle_controls(self):
        self.open_game()
        expect(self.page.locator('#loading')).to_have_count(0, timeout=20000)
        self.page.get_by_role('button', name='观察场景细节').click()
        expect(self.page.locator('#toast')).to_contain_text('枝叶')
        self.page.locator('[data-weather="rain"]').click()
        expect(self.page.locator('[data-weather="rain"]')).to_have_attribute('aria-pressed', 'true')
        self.page.get_by_role('button', name='观察场景细节').click()
        expect(self.page.locator('#toast')).to_contain_text('岩石')
        for detail in ['城堡', '蘑菇', '火焰', '枝叶']:
            self.page.get_by_role('button', name='观察场景细节').click()
            expect(self.page.locator('#toast')).to_contain_text(detail)
        self.page.get_by_role('button', name='返回全景', exact=True).click()
        self.page.locator('#start-wave').click()
        expect(self.page.locator('#start-label')).to_have_text('守护进行中')
        self.assertEqual(self.errors, [])

    def test_retries_when_high_performance_context_is_rejected(self):
        self.open_game('''
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, options) {
                if (type === 'webgl2' && options &&
                    (options.antialias || options.powerPreference === 'high-performance')) return null;
                return original.call(this, type, options);
            };
        ''', '?quality=high')
        self.assert_playable()

    def test_webgl1_only_has_specific_diagnosis_and_retry(self):
        self.open_game('''
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, options) {
                return type === 'webgl2' ? null : original.call(this, type, options);
            };
        ''')
        expect(self.page.locator('#graphics-diagnostics')).to_contain_text('WEBGL2_UNAVAILABLE')
        expect(self.page.locator('#loading')).to_contain_text('Safari')
        expect(self.page.get_by_role('link', name='低画质重试')).to_have_attribute('href', './game.html?quality=low')
        self.assertEqual(self.errors, [])

    def test_blocked_gpu_has_distinct_diagnosis(self):
        self.open_game('''
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, options) {
                return ['webgl2', 'webgl', 'experimental-webgl'].includes(type)
                    ? null : original.call(this, type, options);
            };
        ''')
        expect(self.page.locator('#graphics-diagnostics')).to_contain_text('GRAPHICS_UNAVAILABLE')
        self.assertEqual(self.errors, [])

    def test_other_initialization_errors_are_not_labeled_as_webgl_failure(self):
        self.open_game('window.ResizeObserver = class { constructor() { throw new Error("observer-test-failure"); } };')
        expect(self.page.locator('#graphics-diagnostics')).to_contain_text('INIT_FAILED')
        expect(self.page.locator('#graphics-diagnostics')).to_contain_text('observer-test-failure')
        self.assertEqual(self.errors, [])

    def test_missing_float_render_targets_still_allows_battle(self):
        self.open_game('''
            const original = WebGL2RenderingContext.prototype.getExtension;
            WebGL2RenderingContext.prototype.getExtension = function(name) {
                return name === 'EXT_color_buffer_float' ? null : original.call(this, name);
            };
        ''', '?quality=high')
        self.assert_playable()
        self.assertTrue(self.page.evaluate('window.__lightbean.world.composer == null'))

    def test_context_loss_offers_recovery(self):
        self.open_game()
        expect(self.page.locator('#loading')).to_have_count(0, timeout=20000)
        self.page.evaluate('''window.__lightbean.world.renderer.getContext()
            .getExtension('WEBGL_lose_context').loseContext()''')
        expect(self.page.locator('#graphics-diagnostics')).to_contain_text('CONTEXT_LOST')
        expect(self.page.get_by_role('link', name='低画质重试')).to_be_visible()
        self.assertEqual(self.errors, [])


if __name__ == '__main__':
    unittest.main()
