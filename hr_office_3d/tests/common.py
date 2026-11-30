from odoo.tests import TransactionCase, new_test_user


class Office3DCommon(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Models
        cls.WorkLocation = cls.env['hr.work.location']
        cls.Desk = cls.env['hr.office.desk']
        cls.Employee = cls.env['hr.employee']
        # Instances
        cls.hr_officer = new_test_user(cls.env, login='office_3d_officer', groups='hr.group_hr_user')
        cls.plain_user = new_test_user(cls.env, login='office_3d_user', groups='base.group_user')
        cls.office = cls._create_office()
        cls.alice = cls.Employee.create({'name': "Alice Office"})
        cls.bob = cls.Employee.create({'name': "Bob Office"})
        cls.desk = cls._create_desk(employee_id=cls.alice.id)
        cls.wall = cls.env['hr.office.wall'].create({
            'work_location_id': cls.office.id,
            'x1': 0.0,
            'y1': 0.0,
            'x2': 10.0,
            'y2': 0.0,
        })

    @classmethod
    def _create_office(cls, **kwargs):
        return cls.WorkLocation.create({
            'name': "Test Office",
            'location_type': 'office',
            'office_width': 10.0,
            'office_depth': 8.0,
            **kwargs,
        })

    @classmethod
    def _create_desk(cls, **kwargs):
        return cls.Desk.create({
            'name': "Test Desk",
            'work_location_id': cls.office.id,
            'pos_x': 2.0,
            'pos_y': 3.0,
            'rotation': 90.0,
            **kwargs,
        })
