import { ObjectId } from 'mongodb';


export const FRIENDLINESS_RESPONSES = ['Yes', 'Restricted', 'No'];
export const RESTRICTION_OPTIONS =
[
    'Ask staff first',
    'No flash',
    'No tripods or large equipment',
    'Only in certain areas',
    'No filming of staff or other customers',
    'Professional or commercial shoots require booking',
    'Other'
];
export const CROWD_LEVELS = ['quiet', 'moderate', 'busy', 'packed'];
export const TIME_SLOTS = ['Morning', 'Afternoon', 'Evening', 'Night'];
export const DAYS_OF_WEEK = [
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
];
export const MAX_NOTE_LENGTH = 200;


export const checkString = (str, varName) =>
    {
        if(str === undefined || str === null) throw `${varName} must be provided`;

        if(typeof str !== 'string') throw `${varName} must be a string`;

        str = str.trim();

        if(str.length === 0) throw `${varName} cannot be empty or just spaces`;

        return str;
    };


export const checkId = (id, varName) =>
    {
        if(id instanceof ObjectId) return id.toString();

        id = checkString(id, varName);

        if(!ObjectId.isValid(id)) throw `${varName} is not a valid ObjectId`;

        return id;
};


//checks a value against a list of allowed choices (case-insensitive)
//and returns the choice spelled exactly as it is in the list
export const checkChoice = (value, choices, varName) =>
    {
        value = checkString(value, varName);
        const match = choices.find((c) => c.toLowerCase() === value.toLowerCase());

        if(!match) throw `${varName} must be one of: ${choices.join(', ')}`;

        return match;
    };


//1-5 star rating; null/undefined/'' means "not rated" and returns null
//form submissions send strings, so numeric strings are accepted
export const checkStarRating = (value, varName) =>
    {
        if(value === undefined || value === null || value === '') return null;

        if(typeof value === 'string')
        {
            value = value.trim();
            if(value === '') return null;
            if(!/^\d+$/.test(value)) throw `${varName} must be a whole number from 1 to 5`;
            value = Number(value);
        }

        if(typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5)
        {
            throw `${varName} must be a whole number from 1 to 5`;
        }

        return value;
    };


//photoFriendliness / videoFriendliness subdocument
//{ response: 'Yes'|'Restricted'|'No', restrictions: [...], note: string|null }
//returns null if the user didn't answer
export const checkFriendliness = (obj, varName) =>
    {
        if(obj === undefined || obj === null) return null;

        if(typeof obj !== 'object' || Array.isArray(obj)) throw `${varName} must be an object`;

        if(obj.response === undefined || obj.response === null || obj.response === '') return null;

        const response = checkChoice(obj.response, FRIENDLINESS_RESPONSES, `${varName} response`);

        let restrictions = obj.restrictions;

        if(restrictions === undefined || restrictions === null) restrictions = [];

        if(typeof restrictions === 'string') restrictions = [restrictions]; //single checkbox from a form

        if(!Array.isArray(restrictions)) throw `${varName} restrictions must be an array`;


        let note = obj.note;

        if(note === undefined || note === null || (typeof note === 'string' && note.trim() === '')) note = null;

        else
        {
            note = checkString(note, `${varName} note`);
            if(note.length > MAX_NOTE_LENGTH) throw `${varName} note must be at most ${MAX_NOTE_LENGTH} characters`;
        }


        if(response !== 'Restricted')
        {
            //restrictions and the note only apply to "Restricted", so drop anything else that was sent
            //(a user may tick boxes, then switch their answer to Yes or No)
            return { response, restrictions: [], note: null };
        }

        if(restrictions.length === 0) throw `${varName}: pick at least one restriction`;

        const cleaned = [];

        for(const r of restrictions)
        {
            const choice = checkChoice(r, RESTRICTION_OPTIONS, `${varName} restriction`);
            if(!cleaned.includes(choice)) cleaned.push(choice);
        }

        if(cleaned.includes('Other') && note === null) throw `${varName}: a note is required when "Other" is selected`;

        return { response, restrictions: cleaned, note };
    };


//crowdLevel subdocument
//{ response: 'quiet'|'moderate'|'busy'|'packed', visitTimeSlot, visitDayOfWeek }
//returns null if the user didn't answer; time slot and day are required with a response
export const checkCrowdLevel = (obj, varName = 'crowdLevel') => {
    if(obj === undefined || obj === null) return null;
    if(typeof obj !== 'object' || Array.isArray(obj)) throw `${varName} must be an object`;
    if(obj.response === undefined || obj.response === null || obj.response === '') return null;

    return {
        response: checkChoice(obj.response, CROWD_LEVELS, `${varName} response`),
        visitTimeSlot: checkChoice(obj.visitTimeSlot, TIME_SLOTS, `${varName} visit time slot`),
        visitDayOfWeek: checkChoice(obj.visitDayOfWeek, DAYS_OF_WEEK, `${varName} visit day of week`)
    };
};


//validates everything a user can submit in one rating
//returns a clean object; throws if nothing at all was rated
export const checkRatingInput = (input) => {
    if(!input || typeof input !== 'object' || Array.isArray(input)) throw 'Rating data must be an object';

    const clean = {
        lighting: checkStarRating(input.lighting, 'Lighting'),
        aestheticAppeal: checkStarRating(input.aestheticAppeal, 'Aesthetic appeal'),
        outdoorSpace: checkStarRating(input.outdoorSpace, 'Outdoor space'),
        networkingAtmosphere: checkStarRating(input.networkingAtmosphere, 'Networking atmosphere'),
        photoFriendliness: checkFriendliness(input.photoFriendliness, 'Photo friendliness'),
        videoFriendliness: checkFriendliness(input.videoFriendliness, 'Video friendliness'),
        crowdLevel: checkCrowdLevel(input.crowdLevel, 'Crowd level')
    };

    const ratedSomething = Object.values(clean).some((v) => v !== null);
    if(!ratedSomething) throw 'Rate at least one attribute';

    return clean;
};
export const ACCOUNT_ROLES = ['general', 'creator', 'business', 'admin'];
export const PUBLIC_REGISTRATION_ROLES = ['general', 'creator', 'business'];



export const checkEmail = (email, varName = 'Email') => {
    email = checkString(email, varName).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw `${varName} is not a valid email address`;
    return email;
};


//implementing username validation
export const checkUsername = (username) => {
    username = checkString(username, 'Username').toLowerCase();

    if(!/^[a-z0-9_]{5,30}$/.test(username))
    {
        //logic
        throw 'Username must contain 5-30 letters, numbers, or underscores';
    }

    return username;
};

//implementing name validation
export const checkName = (name, varName) => {
    name = checkString(name, varName);

    if(name.length > 50)
    {
        throw `${varName} cannot exceed 50 characters`;
    }

    return name;
};

//implementing city validation
export const checkCity = (city) => {
    city = checkString(city, 'city');

    if(city.length > 100)
    {
        throw 'city cannot exceed 100 characters';
    }

    return city;
};

//Impelementing state validation
export const checkState = (state) => {
    state = checkString(state, 'state').toUpperCase();

    const validStates = [
        'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE',
        'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS',
        'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS',
        'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY',
        'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
        'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV',
        'WI', 'WY', 'DC'
    ];

    if(!validStates.includes(state))
    {
        throw 'state must be a valid US state abbreviation';
    }

    return state;
};

//Implementing bio validation
export const checkBio = (bio) => {
    if(bio === undefined || bio === null)
    {
        return '';
    }

    if(typeof bio !== 'string')
    {
        throw 'Bio must be a string';
    }

    bio = bio.trim();

    if(bio.length > 500)
    {
        throw 'Bio cannot exceed 500 characters';
    }

    return bio;
};


export const checkPassword = (password, varName = 'Password') => {
    if(typeof password !== 'string' || password.length === 0) throw `${varName} must be provided`;
    if(/\s/.test(password)) throw `${varName} cannot contain spaces`;
    if(password.length < 8) throw `${varName} must be at least 8 characters long`;
    if(!/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        throw `${varName} must contain at least one uppercase letter, one number, and one special character`;
    }
    if(Buffer.byteLength(password, 'utf8') > 72)
    {
        throw 'Password cannot exceed 72 bytes';
    }
    return password;
};

//implementing password confirmation validation
export const checkPasswordConfirmation = (password, confirmPassword) => {
    if(typeof confirmPassword !== 'string')
    {
        throw 'Password confirmation must be a string';
    }

    if(password !== confirmPassword)
    {
        throw 'Passwords do not match';
    }

    return true;
};


export const checkUrl = (url, varName = 'URL') => {
    url = checkString(url, varName);
    try {
        const parsed = new URL(url);
        if(!['http:', 'https:'].includes(parsed.protocol)) throw 'invalid';
        return parsed.href;
    } catch {
        throw `${varName} must be a valid http:// or https:// URL`;
    }
};

export const checkZipCode = (zip, varName = 'ZIP code') => {
    zip = checkString(zip, varName);
    if(!/^\d{5}$/.test(zip)) throw `${varName} must be a 5-digit number`;
    return zip;
};

export const checkCoordinates = (lng, lat) => {
    if (typeof lng !== 'number' && typeof lng !== 'string') {
        throw 'Longitude must be a number or numeric string';
    }

    if (typeof lat !== 'number' && typeof lat !== 'string') {
        throw 'Latitude must be a number or numeric string';
    }

    if (typeof lng === 'string') {
        lng = checkString(lng, 'Longitude');
    }

    if (typeof lat === 'string') {
        lat = checkString(lat, 'Latitude');
    }

    const longitude = Number(lng);
    const latitude = Number(lat);

    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw 'Longitude must be between -180 and 180';
    }

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        throw 'Latitude must be between -90 and 90';
    }

    return [longitude, latitude];
};


// Used by the 3-layer location deduplication pipeline
export const normalizeBusinessName = (name) => {
    return checkString(name, 'Business name')
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\b(nyc|cafe|coffee|shop|llc|inc|co|the)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
};

export const normalizeAddress = (address) => {
    if (!address || typeof address !== 'object' || Array.isArray(address)) {
        throw 'Address must be an object';
    }

    return [
        address.street,
        address.unit,
        address.city,
        address.state,
        address.zipCode,
        address.landmarkOrStreetIntersection
    ]
        .filter((value) => typeof value === 'string' && value.trim() !== '')
        .join(' ')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

export const checkAddress = (address) => {
    if (!address || typeof address !== 'object' || Array.isArray(address)) {
        throw 'Address must be an object';
    }

    const optionalString = (value, fieldName) => {
        if (value === undefined || value === null) return null;
        if (typeof value === 'string' && value.trim() === '') return null;

        return checkString(value, fieldName);
    };

    const street = optionalString(address.street, 'Street');
    const unit = optionalString(address.unit, 'Unit');
    const city = checkCity(address.city);
    const state = checkState(address.state);

    let zipCode = optionalString(address.zipCode, 'ZIP code');

    if (zipCode !== null) {
        zipCode = checkZipCode(zipCode);
    }

    const landmarkOrStreetIntersection = optionalString(
        address.landmarkOrStreetIntersection,
        'Landmark or street intersection'
    );

    if (street === null && landmarkOrStreetIntersection === null) {
        throw 'A street address or landmark/street intersection is required';
    }

    return {
        street,
        unit,
        city,
        state,
        zipCode,
        landmarkOrStreetIntersection
    };
};

export const checkStringArray = (values, fieldName) => {
    if (!Array.isArray(values)) {
        throw `${fieldName} must be an array`;
    }

    const validatedValues = values.map((value, index) =>
        checkString(value, `${fieldName} item ${index + 1}`)
    );

    return [...new Set(validatedValues)];
};

export const checkOperatingHours = (operatingHours) => {
    if (!operatingHours || typeof operatingHours !== 'object' ||
        Array.isArray(operatingHours)) {
        throw 'Operating hours must be an object';
    }

    const days = [
        'monday', 'tuesday', 'wednesday',
        'thursday', 'friday', 'saturday', 'sunday'
    ];

    const validatedHours = {};

    for (const day of days) {
        validatedHours[day] = checkString(
            operatingHours[day],
            `${day} operating hours`
        );
    }

    return validatedHours;
};
