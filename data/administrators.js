import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import { administrators } from '../config/mongoCollections.js';
import {
    checkId,
    checkEmail,
    checkPassword,
    checkName
} from '../helpers.js';

const SALT_ROUNDS = 10;

// Exclude sensitive credentials from returned administrator objects
const toPublicAdmin = (admin) => ({
    _id: admin._id.toString(),
    email: admin.email,
    displayName: admin.displayName,
    isActive: admin.isActive,
    createdAt: admin.createdAt,
    lastLoginAt: admin.lastLoginAt
});

// Establish unique administrator email index
export const createAdminIndexes = async () => {
    const adminCollection = await administrators();

    await adminCollection.createIndex(
        { email: 1 },
        { unique: true }
    );
};

// Create administrator account
export const createAdmin = async (email, password, displayName) => {
    email = checkEmail(email);
    password = checkPassword(password);
    displayName = checkName(displayName, 'Display name');

    const adminCollection = await administrators();

    const existingAdmin = await adminCollection.findOne({ email });

    if (existingAdmin !== null) {
        throw 'An administrator with that email already exists';
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const newAdmin = {
        email,
        hashedPassword,
        displayName,
        isActive: true,
        createdAt: new Date(),
        lastLoginAt: null
    };

    const insertInfo = await adminCollection.insertOne(newAdmin);

    if (
        insertInfo.acknowledged === false ||
        insertInfo.insertedId === undefined ||
        insertInfo.insertedId === null
    ) {
        throw 'Could not create administrator account';
    }

    return toPublicAdmin({
        ...newAdmin,
        _id: insertInfo.insertedId
    });
};

// Authenticate administrator
export const loginAdmin = async (email, password) => {
    email = checkEmail(email);
    password = checkPassword(password);

    const adminCollection = await administrators();

    const admin = await adminCollection.findOne({ email });

    if (admin === null || admin.isActive !== true) {
        throw 'Invalid administrator credentials';
    }

    const passwordMatch = await bcrypt.compare(
        password,
        admin.hashedPassword
    );

    if (passwordMatch === false) {
        throw 'Invalid administrator credentials';
    }

    const lastLoginAt = new Date();

    const updatedAdmin = await adminCollection.findOneAndUpdate(
        {
            _id: admin._id,
            isActive: true
        },
        {
            $set: { lastLoginAt }
        },
        {
            returnDocument: 'after'
        }
    );

    if (updatedAdmin === null) {
        throw 'Unable to authenticate administrator';
    }

    return toPublicAdmin(updatedAdmin);
};

// Retrieve active administrator by ID
export const getAdminById = async (adminId) => {
    adminId = checkId(adminId, 'Administrator ID');

    const adminCollection = await administrators();

    const admin = await adminCollection.findOne({
        _id: new ObjectId(adminId),
        isActive: true
    });

    if (admin === null) {
        throw 'Active administrator not found';
    }

    return toPublicAdmin(admin);
};