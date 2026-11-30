from odoo.exceptions import AccessError, ValidationError
from odoo.tests import tagged

from .common import Office3DCommon


@tagged('post_install', '-at_install')
class TestOfficeWall(Office3DCommon):

    def test_wall_inside_office(self):
        with self.assertRaises(ValidationError):
            self.wall.x2 = 10.5
        with self.assertRaises(ValidationError):
            self.wall.y1 = -0.25
        self.wall.write({'x1': 10.0, 'y1': 8.0, 'x2': 0.0, 'y2': 8.0})

    def test_wall_needs_length(self):
        with self.assertRaises(ValidationError):
            self.wall.write({'x2': 0.0, 'y2': 0.0})

    def test_plain_user_cannot_move_walls(self):
        with self.assertRaises(AccessError):
            self.wall.with_user(self.plain_user).write({'x2': 5.0})
        self.wall.with_user(self.hr_officer).write({'x2': 5.0})
        self.assertEqual(self.wall.x2, 5.0)
