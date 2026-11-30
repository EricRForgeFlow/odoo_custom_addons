# Run in `odoo shell` on a database with hr_office_3d's demo data: gives a few
# seated employees a user who is online, so their chairs show as present (green).
# Presence stays online until that user's own websocket disconnects, so it lasts
# through the recording.
ONLINE = ["Marc Demo", "Doris Cole", "Keith Byrd", "Rachel Perry", "Ernest Reed", "Anita Oliver"]

for employee in env["hr.employee"].search([("name", "in", ONLINE)]):
    if not employee.user_id:
        login = employee.name.lower().replace(" ", ".")
        employee.user_id = env["res.users"].create({
            "name": employee.name,
            "login": login,
            "email": f"{login}@example.com",
            "image_1920": employee.image_1920,
        })
    env["mail.presence"].sudo()._update_presence(employee.user_id)
env.cr.commit()
print("online:", ", ".join(env["mail.presence"].search([("status", "=", "online")]).user_id.mapped("name")))
