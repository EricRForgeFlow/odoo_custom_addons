from odoo import api, fields, models
from odoo.exceptions import ValidationError


class HrOfficeDesk(models.Model):
    _name = 'hr.office.desk'
    _description = "Office Desk"
    _order = 'work_location_id, name, id'
    _check_company_auto = True

    name = fields.Char(required=True, default="Desk")
    work_location_id = fields.Many2one(
        'hr.work.location',
        string="Office",
        required=True,
        ondelete='cascade',
        index=True,
        domain="[('location_type', '=', 'office')]",
    )
    company_id = fields.Many2one(related='work_location_id.company_id', store=True)
    employee_id = fields.Many2one('hr.employee', string="Employee", check_company=True, index='btree_not_null')
    pos_x = fields.Float(string="X (m)", help="Distance of the desk centre from the left edge of the floor.")
    pos_y = fields.Float(string="Y (m)", help="Distance of the desk centre from the back edge of the floor.")
    rotation = fields.Float(string="Rotation (°)")

    _employee_uniq = models.Constraint('unique(employee_id)', "An employee can only sit at one desk.")

    @api.constrains('pos_x', 'pos_y', 'work_location_id')
    def _check_inside_office(self):
        for desk in self:
            office = desk.work_location_id
            if not (0.0 <= desk.pos_x <= office.office_width and 0.0 <= desk.pos_y <= office.office_depth):
                raise ValidationError(self.env._(
                    "Desk %(desk)s must stand inside the %(width)s × %(depth)s m floor of %(office)s.",
                    desk=desk.name,
                    width=office.office_width,
                    depth=office.office_depth,
                    office=office.name,
                ))
