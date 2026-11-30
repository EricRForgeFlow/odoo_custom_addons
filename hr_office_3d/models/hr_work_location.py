from odoo import api, fields, models
from odoo.exceptions import ValidationError


class HrWorkLocation(models.Model):
    _inherit = 'hr.work.location'

    office_width = fields.Float(string="Floor Width (m)", default=20.0)
    office_depth = fields.Float(string="Floor Depth (m)", default=12.0)
    desk_ids = fields.One2many('hr.office.desk', 'work_location_id', string="Desks")
    wall_ids = fields.One2many('hr.office.wall', 'work_location_id', string="Walls")
    desk_count = fields.Integer(compute='_compute_desk_count')

    @api.constrains('office_width', 'office_depth')
    def _check_office_size(self):
        if any(location.office_width <= 0 or location.office_depth <= 0 for location in self):
            raise ValidationError(self.env._("The floor of an office must have a positive width and depth."))

    @api.depends('desk_ids')
    def _compute_desk_count(self):
        for location in self:
            location.desk_count = len(location.desk_ids)

    def action_open_office_3d(self):
        self.ensure_one()
        return {
            'type': 'ir.actions.client',
            'tag': 'hr_office_3d.office_view',
            'name': self.name,
            'params': {'work_location_id': self.id},
        }

    @api.model
    def get_office_3d_offices(self):
        offices = self.search([('location_type', '=', 'office')])
        return [{'id': office.id, 'name': office.name, 'desk_count': office.desk_count} for office in offices]

    def get_office_3d_data(self):
        self.ensure_one()
        employees = self.env['hr.employee.public'].browse(self.desk_ids.employee_id.ids)
        employee_data = {
            employee.id: {
                'id': employee.id,
                'name': employee.name,
                'job_title': employee.job_title or "",
                'presence': employee.hr_presence_state,
            }
            for employee in employees
        }
        return {
            'id': self.id,
            'name': self.name,
            'width': self.office_width,
            'depth': self.office_depth,
            'can_edit': self.env.user.has_group('hr.group_hr_user'),
            'walls': [
                {'id': wall.id, 'x1': wall.x1, 'y1': wall.y1, 'x2': wall.x2, 'y2': wall.y2}
                for wall in self.wall_ids
            ],
            'desks': [
                {
                    'id': desk.id,
                    'name': desk.name,
                    'x': desk.pos_x,
                    'y': desk.pos_y,
                    'rotation': desk.rotation,
                    'employee': employee_data.get(desk.employee_id.id, False),
                }
                for desk in self.desk_ids
            ],
        }
