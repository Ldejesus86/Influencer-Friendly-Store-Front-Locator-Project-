//client-side checks for the rating form
//the server checks everything again, this just gives faster feedback
(function () {
    const form = document.getElementById('rating-form');
    if(!form) return;
    const errorBox = document.getElementById('rating-error');
 
    const checkedValue = (name) => {
        const input = form.querySelector(`input[name="${name}"]:checked`);
        return input ? input.value : '';
    };
 
    //only show the restrictions checklist when "Restricted" is picked
    const updateRestrictions = () => {
        for(const fieldset of form.querySelectorAll('.friendliness-field'))
        {
            const field = fieldset.dataset.field;
            const box = fieldset.querySelector('.restrictions');
            box.hidden = checkedValue(`${field}[response]`) !== 'Restricted';
        }
    };
    form.addEventListener('change', updateRestrictions);
    updateRestrictions();
 
    const showError = (message) => {
        errorBox.textContent = message;
        errorBox.hidden = false;
        errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
 
    form.addEventListener('submit', (event) => {
        const errors = [];
        let ratedSomething = false;
 
        for(const name of ['lighting', 'aestheticAppeal', 'outdoorSpace', 'networkingAtmosphere'])
        {
            if(checkedValue(name) !== '') ratedSomething = true;
        }
 
        for(const fieldset of form.querySelectorAll('.friendliness-field'))
        {
            const field = fieldset.dataset.field;
            const label = fieldset.querySelector('legend').textContent.replace('?', '');
            const response = checkedValue(`${field}[response]`);
            if(response === '') continue;
            ratedSomething = true;
            if(response !== 'Restricted') continue;
 
            const picked = [...fieldset.querySelectorAll('input[type="checkbox"]:checked')].map((c) => c.value);
            const note = fieldset.querySelector('input[type="text"]').value.trim();
            if(picked.length === 0) errors.push(`${label}: pick at least one restriction.`);
            if(picked.includes('Other') && note === '') errors.push(`${label}: a note is required when "Other" is selected.`);
        }
 
        if(checkedValue('crowdLevel[response]') !== '')
        {
            ratedSomething = true;
            if(!form.elements['crowdLevel[visitTimeSlot]'].value) errors.push('Crowd level: choose when you visited.');
            if(!form.elements['crowdLevel[visitDayOfWeek]'].value) errors.push('Crowd level: choose the day you visited.');
        }
 
        if(!ratedSomething) errors.push('Rate at least one thing.');
 
        if(errors.length > 0)
        {
            event.preventDefault();
            showError(errors.join(' '));
        }
    });
})();
 