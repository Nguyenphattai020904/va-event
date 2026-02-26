#!/bin/bash
# Quick setup script for VA Event system

echo "VA Event v2 Database Setup"
echo "=========================="

# 1. Recreate database and load schema
echo "Running database scripts..."
mysql -u root -p < sql/00_drop_recreate.sql
mysql -u root -p va_event < sql/01_schema.sql
mysql -u root -p va_event < sql/02_seed.sql

echo ""
echo "Setup Complete."
echo ""
echo "Next Steps:"
echo "1. Update .env (DB_NAME=va_event, ADMIN_SECRET, ZNS credentials, etc.)"
echo "2. Run: npm install"
echo "3. Run: npm start"
echo ""
