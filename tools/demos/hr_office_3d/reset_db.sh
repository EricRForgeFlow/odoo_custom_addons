#!/bin/bash
# Recreate the throwaway database of the video (office_demo) from its prepared
# copy (office_demo_base), so a validate or record run starts from the same data.
#   tools/demos/hr_office_3d/reset_db.sh [../odoo-sandbox-20]
SANDBOX=${1:-$(dirname "$0")/../../../../odoo-sandbox-20}
cd "$SANDBOX" || exit 1
docker compose run --rm odoo odoo db duplicate -f office_demo_base office_demo 2>&1 | grep -iE "error|traceback"
echo "office_demo reset from office_demo_base"
