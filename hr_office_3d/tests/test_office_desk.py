from odoo.exceptions import AccessError, UserError, ValidationError
from odoo.tests import tagged
from odoo.tools import mute_logger

from .common import Office3DCommon


@tagged('post_install', '-at_install')
class TestOfficeDesk(Office3DCommon):

    def test_employee_sits_at_one_desk(self):
        with mute_logger('odoo.sql_db'), self.assertRaises(Exception), self.cr.savepoint():
            self._create_desk(employee_id=self.alice.id)
        self._create_desk(employee_id=self.bob.id)

    def test_desk_inside_office(self):
        with self.assertRaises(ValidationError):
            self._create_desk(pos_x=10.5)
        with self.assertRaises(ValidationError):
            self.desk.pos_y = -0.1
        self._create_desk(pos_x=10.0, pos_y=8.0)

    def test_office_size_positive(self):
        with self.assertRaises(ValidationError):
            self.office.office_width = 0.0

    def test_employee_from_other_company(self):
        other_company = self.env['res.company'].create({'name': "Other Office Company"})
        stranger = self.Employee.create({'name': "Stranger", 'company_id': other_company.id})
        with self.assertRaises(UserError):
            self._create_desk(employee_id=stranger.id)

    def test_office_3d_data(self):
        data = self.office.with_user(self.plain_user).get_office_3d_data()
        self.assertEqual((data['width'], data['depth']), (10.0, 8.0))
        self.assertFalse(data['can_edit'])
        self.assertEqual(data['walls'], [{'id': self.wall.id, 'x1': 0.0, 'y1': 0.0, 'x2': 10.0, 'y2': 0.0}])
        self.assertEqual(len(data['desks']), 1)
        desk = data['desks'][0]
        self.assertEqual((desk['x'], desk['y'], desk['rotation']), (2.0, 3.0, 90.0))
        self.assertEqual(desk['employee']['id'], self.alice.id)
        self.assertEqual(desk['employee']['name'], "Alice Office")
        self.assertIn(desk['employee']['presence'], ('present', 'absent', 'out_of_working_hour'))
        self.assertTrue(self.office.with_user(self.hr_officer).get_office_3d_data()['can_edit'])

    def test_empty_desk_data(self):
        self._create_desk(name="Free Desk")
        desks = {desk['name']: desk for desk in self.office.get_office_3d_data()['desks']}
        self.assertFalse(desks['Free Desk']['employee'])

    def test_offices_list(self):
        self._create_office(name="Home Base", location_type='home')
        offices = {office['name']: office for office in self.WorkLocation.get_office_3d_offices()}
        self.assertEqual(offices["Test Office"]['desk_count'], 1)
        self.assertNotIn("Home Base", offices)

    def test_plain_user_cannot_move_desks(self):
        with self.assertRaises(AccessError):
            self.desk.with_user(self.plain_user).write({'pos_x': 4.0})
        self.desk.with_user(self.hr_officer).write({'pos_x': 4.0})
        self.assertEqual(self.desk.pos_x, 4.0)

    def test_open_office_3d_action(self):
        action = self.office.action_open_office_3d()
        self.assertEqual(action['tag'], 'hr_office_3d.office_view')
        self.assertEqual(action['params'], {'work_location_id': self.office.id})
