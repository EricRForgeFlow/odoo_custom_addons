from odoo import api, fields, models
from odoo.exceptions import ValidationError


class HrOfficeWall(models.Model):
    _name = 'hr.office.wall'
    _description = "Office Wall"
    _order = 'work_location_id, id'

    work_location_id = fields.Many2one(
        'hr.work.location',
        string="Office",
        required=True,
        ondelete='cascade',
        index=True,
    )
    company_id = fields.Many2one(related='work_location_id.company_id', store=True)
    x1 = fields.Float(string="Start X (m)")
    y1 = fields.Float(string="Start Y (m)")
    x2 = fields.Float(string="End X (m)")
    y2 = fields.Float(string="End Y (m)")

    @api.constrains('x1', 'y1', 'x2', 'y2', 'work_location_id')
    def _check_wall(self):
        for wall in self:
            office = wall.work_location_id
            if (wall.x1, wall.y1) == (wall.x2, wall.y2):
                raise ValidationError(self.env._("A wall must start and end at different points."))
            if not all(
                0.0 <= x <= office.office_width and 0.0 <= y <= office.office_depth
                for x, y in ((wall.x1, wall.y1), (wall.x2, wall.y2))
            ):
                raise ValidationError(self.env._(
                    "Walls must stand inside the %(width)s × %(depth)s m floor of %(office)s.",
                    width=office.office_width,
                    depth=office.office_depth,
                    office=office.name,
                ))
