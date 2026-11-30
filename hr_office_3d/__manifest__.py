{
    'name': 'Office 3D Map',
    'version': '20.0.1.0.0',
    'category': 'Human Resources/Employees',
    'summary': 'See in 3D where each employee sits in the office',
    'description': """
Office 3D Map
=============

Draws an office in 3D (floor, walls, desks and chairs) with three.js and shows
who sits at each desk, with their presence. HR officers drag desks around the
floor and assign employees to them.
""",
    'depends': ['hr'],
    'data': [
        'security/ir.access.csv',
        'views/hr_work_location_views.xml',
        'views/hr_office_3d_menus.xml',
    ],
    'demo': ['demo/hr_office_3d_demo.xml'],
    'assets': {
        'web.assets_backend': [
            'hr_office_3d/static/src/**/*',
        ],
    },
    'icon': '/hr_office_3d/static/description/icon.svg',
    'author': 'ForgeFlow',
    'license': 'LGPL-3',
}
