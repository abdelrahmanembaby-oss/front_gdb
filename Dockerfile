# Use the official Node.js image as a base
FROM node:20-alpine AS build

# Set the working directory
WORKDIR /app

# Install dependencies needed for native modules
RUN apk add --no-cache libc6-compat

# Copy package.json and yarn.lock (or package-lock.json) first to leverage caching
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci

# Copy the rest of your application code
COPY . .

# Build the application
RUN npm run build

# Use nginx to serve the application
FROM nginx:alpine

# Copy the built files from the build stage to the nginx HTML directory
COPY --from=build /app/dist /usr/share/nginx/html

# Copy a custom nginx configuration file
# COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
