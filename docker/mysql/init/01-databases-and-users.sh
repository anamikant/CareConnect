#!/bin/sh
# Runs once, on the first start of an empty data volume (docker-entrypoint-initdb.d).
# Creates the application databases plus two least-privilege accounts (plan §8.4):
#   - the app user:       DML only (SELECT, INSERT, UPDATE, DELETE), no DDL
#   - the migration user: full control of the CareConnect databases, used only by Knex migrations
set -eu

sql=""
for db in $CC_DATABASES; do
  sql="$sql
CREATE DATABASE IF NOT EXISTS \`$db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
done

sql="$sql
CREATE USER IF NOT EXISTS '$CC_APP_USER'@'%' IDENTIFIED BY '$CC_APP_PASSWORD';
CREATE USER IF NOT EXISTS '$CC_MIGRATION_USER'@'%' IDENTIFIED BY '$CC_MIGRATION_PASSWORD';"

for db in $CC_DATABASES; do
  sql="$sql
GRANT SELECT, INSERT, UPDATE, DELETE ON \`$db\`.* TO '$CC_APP_USER'@'%';
GRANT ALL PRIVILEGES ON \`$db\`.* TO '$CC_MIGRATION_USER'@'%';"
done

sql="$sql
FLUSH PRIVILEGES;"

echo "$sql" | mysql --protocol=socket -uroot -p"$MYSQL_ROOT_PASSWORD"
echo "careconnect init: created databases [$CC_DATABASES] and users [$CC_APP_USER, $CC_MIGRATION_USER]"
