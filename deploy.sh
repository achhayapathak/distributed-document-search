#!/bin/bash

# Simple script to switch traffic between blue and green environments

CURRENT_ENV=$(grep -o "server api-[a-z]*:3000;" nginx.conf | head -n 1 | awk -F'-' '{print $2}' | awk -F':' '{print $1}')

if [ "$CURRENT_ENV" = "blue" ]; then
    NEW_ENV="green"
    OLD_ENV="blue"
else
    NEW_ENV="blue"
    OLD_ENV="green"
fi

echo "Currently active: $CURRENT_ENV. Switching to: $NEW_ENV..."

# Update nginx.conf
sed -i.bak -e "s/server api-$CURRENT_ENV:3000;/# server api-$CURRENT_ENV:3000;/g" nginx.conf
sed -i.bak -e "s/# server api-$NEW_ENV:3000;/server api-$NEW_ENV:3000;/g" nginx.conf

echo "Reloading Nginx..."
docker exec ds-nginx nginx -s reload

echo "Traffic switched to $NEW_ENV successfully!"
