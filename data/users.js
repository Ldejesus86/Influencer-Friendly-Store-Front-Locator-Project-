import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import { users, locations } from '../config/mongoCollections.js';
import { checkId, checkString, checkChoice } from '../helpers.js';

const SALT_ROUNDS = 10;
const USER_ROLES = ['general', 'creator'];

const checkEmail = (email) => {
    email = checkString(email, 'Email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw 'Invalid email address';
    return email;
};

const checkPassword = (password) => {
    if (typeof password !== 'string' || password.length === 0) throw 'Password must be provided';
    if (/\s/.test(password)) throw 'Password cannot contain spaces';
    if (password.length < 8) throw 'Password must be at least 8 characters long';
    return password;
};

// Strips hashedPassword before returning user data to routes/sessions
const toPublicUser = (user) => ({
    _id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    email: user.email,
    role: user.role,
    bio: user.bio || '',
    socialLinks: user.socialLinks || {},
    savedLocations: (user.savedLocations || []).map((id) => id.toString()),
    createdAt: user.createdAt
});

export const createUserIndexes = async () => {
    const userCollection = await users();
    await userCollection.createIndex({ email: 1 }, { unique: true });
    await userCollection.createIndex({ username: 1 }, { unique: true });
};

export const registerUser = async ({ firstName, lastName, username, email, password, role = 'general' }) => {
    firstName = checkString(firstName, 'First name');
    lastName = checkString(lastName, 'Last name');
    username = checkString(username, 'Username').toLowerCase();
    email = checkEmail(email);
    password = checkPassword(password);
    role = checkChoice(role, USER_ROLES, 'Role');

    const userCollection = await users();
    const existing = await userCollection.findOne({ $or: [{ email }, { username }] });
    if (existing) {
        if (existing.email === email) throw 'An account with that email already exists';
        throw 'That username is already taken';
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const newUser = {
        firstName,
        lastName,
        username,
        email,
        hashedPassword,
        role,
        bio: '',
        socialLinks: { instagram: '', tiktok: '', youtube: '', portfolio: '' },
        savedLocations: [],
        createdAt: new Date()
    };

    const insertInfo = await userCollection.insertOne(newUser);
    if (!insertInfo.acknowledged || !insertInfo.insertedId) throw 'Could not create user';

    return toPublicUser({ ...newUser, _id: insertInfo.insertedId });
};

export const loginUser = async (email, password) => {
    email = checkEmail(email);
    password = checkPassword(password);

    const userCollection = await users();
    const user = await userCollection.findOne({ email });
    if (!user) throw 'Invalid email or password';

    const match = await bcrypt.compare(password, user.hashedPassword);
    if (!match) throw 'Invalid email or password';

    return toPublicUser(user);
};

export const getUserById = async (userId) => {
    userId = checkId(userId, 'User id');
    const userCollection = await users();
    const user = await userCollection.findOne({ _id: new ObjectId(userId) });
    if (!user) throw 'User not found';
    return toPublicUser(user);
};

export const toggleSavedLocation = async (userId, locationId) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');

    const locCollection = await locations();
    const locExists = await locCollection.findOne({ _id: new ObjectId(locationId) }, { projection: { _id: 1 } });
    if (!locExists) throw 'Location not found';

    const userCollection = await users();
    const uId = new ObjectId(userId);
    const lId = new ObjectId(locationId);

    const user = await userCollection.findOne({ _id: uId }, { projection: { savedLocations: 1 } });
    if (!user) throw 'User not found';

    const alreadySaved = (user.savedLocations || []).some((id) => id.equals(lId));
    const update = alreadySaved
        ? { $pull: { savedLocations: lId } }
        : { $addToSet: { savedLocations: lId } };

    await userCollection.updateOne({ _id: uId }, update);
    return { saved: !alreadySaved };
};
