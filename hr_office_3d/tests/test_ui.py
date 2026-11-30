from unittest.mock import patch

from odoo.tests import HttpCase, tagged
from odoo.tools import config

from .common import Office3DCommon


@tagged('post_install', '-at_install')
class TestUi(Office3DCommon, HttpCase):

    def setUp(self):
        super().setUp()
        # The test browser may close before its screencast stops, failing a passed test
        self.startPatcher(patch.dict(config.options, {'screencasts': None}))

    def test_office_map(self):
        self._create_desk(name="Bob Desk", employee_id=self.bob.id, pos_x=6.0)
        self._create_desk(name="Free Desk", pos_x=8.0)
        self.browser_js(
            f"/odoo/action-hr_office_3d.action_office_3d_map/{self.office.id}",
            """
            const labels = [...document.querySelectorAll('.o_office_3d_label')].map(
                (label) => label.textContent.trim()
            );
            const input = document.querySelector('.o_office_3d_search input');
            input.value = 'bob';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            setTimeout(() => {
                const results = document.querySelectorAll('.o_office_3d_search_result');
                const ok = labels.length === 2
                    && labels.includes('Alice Office') && labels.includes('Bob Office')
                    && results.length === 1 && results[0].textContent.includes('Bob Office')
                    && (document.querySelector('.o_office_3d_canvas canvas')
                        || document.querySelector('.o_office_3d .alert-warning'));
                if (ok) {
                    console.log('test successful');
                } else {
                    console.error('Unexpected office map: ' + JSON.stringify(labels) + ' '
                        + document.querySelector('.o_office_3d').outerHTML.slice(0, 2000));
                }
            }, 300);
            """,
            ready="!!document.querySelector('.o_office_3d_label')",
            login='admin',
        )
