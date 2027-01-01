/**
 * Single app version for Settings, Backup, Admin, snapshots, and the update banner.
 * Vite injects package.json's version as import.meta.env.VITE_APP_VERSION.
 */
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '0.0.0';
