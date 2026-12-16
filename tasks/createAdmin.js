import 'dotenv/config';
import { createAdmin, createAdminIndexes } from '../data/administrators.js';
import { closeConnection } from '../config/mongoConnection.js';

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const displayName = process.env.ADMIN_DISPLAY_NAME;

try {
    await createAdminIndexes();

    const admin = await createAdmin(
        email,
        password,
        displayName
    );

    console.log('Administrator account created successfully');
    console.log(admin);

} catch (e) {
    console.error('Administrator creation failed:', e);
    process.exitCode = 1;

} finally {
    await closeConnection();
}