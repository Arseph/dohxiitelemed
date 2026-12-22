<script setup lang="ts">
import { cStatus } from "@/components/snackbars/cStatus";
import { axiosIns } from "@/plugins/axios";
import { onMounted, ref, watch } from "vue";

const patientpform = ref<VForm>();
const { isError, errorMessage, isSuccess, successMessage } = cStatus();
const props = defineProps({
    patient: { type: Object, required: true },
});

const emit = defineEmits(["close", "updated", "editing-changed"]);

const profileformp = ref({
    ...props.patient
});
const isSaving = ref(false);

// The record as last loaded, to go back to on Cancel. props.patient is only a list row.
let loadedPatient: Record<string, any> = { ...props.patient };

const religions = [
    { code: 'AGLIP', text: 'AGLIPAY' },
    { code: 'ALLY', text: 'ALLIANCE OF BIBLE CHRISTIAN COMMUNITIES' },
    { code: 'ANGLI', text: 'ANGLICAN' },
    { code: 'BAPTI', text: 'BAPTIST' },
    { code: 'BRNAG', text: 'BORN AGAIN CHRISTIAN' },
    { code: 'BUDDH', text: 'BUDDHISM' },
    { code: 'CATHO', text: 'CATHOLIC' },
    { code: 'XTIAN', text: 'CHRISTIAN' },
    { code: 'CHOG', text: 'CHURCH OF GOD' },
    { code: 'EVANG', text: 'EVANGELICAL' },
    { code: 'IGNIK', text: 'IGLESIA NI CRISTO' },
    { code: 'MUSLI', text: 'ISLAM' },
    { code: 'JEWIT', text: 'JEHOVAHS WITNESS' },
    { code: 'MORMO', text: 'LDS-MORMONS' },
    { code: 'LRCM', text: 'LIFE RENEWAL CHRISTIAN MINISTRY' },
    { code: 'LUTHR', text: 'LUTHERAN' },
    { code: 'METOD', text: 'METHODIST' },
    { code: 'PENTE', text: 'PENTECOSTAL' },
    { code: 'PROTE', text: 'PROTESTANT' },
    { code: 'SVDAY', text: 'SEVENTH DAY ADVENTIST' },
    { code: 'UCCP', text: 'UCCP' },
    { code: 'UNKNO', text: 'UNKNOWN' },
    { code: 'WESLY', text: 'WESLEYAN' },
];

const educationalAttainments = [
    { code: '01', text: 'ELEMENTARY EDUCATION' },
    { code: '02', text: 'HIGH SCHOOL EDUCATION' },
    { code: '03', text: 'COLLEGE' },
    { code: '04', text: 'POSTGRADUATE PROGRAM' },
    { code: '05', text: 'NO FORMAL EDUCATION' },
    { code: '06', text: 'NOT APPLICABLE' },
    { code: '07', text: 'VOCATIONAL' },
];

const civilStatusOptions = [
    { title: 'Single', value: '0' },
    { title: 'Married', value: '1' },
    { title: 'Widowed', value: '2' },
    { title: 'Separated', value: '3' },
    { title: 'Divorced', value: '4' },
];

const indigenGroup = [
    { title: 'Igorot', value: '0' },
    { title: 'Aeta', value: '1' },
    { title: 'Mangyan', value: '2' },
    { title: 'Lumad', value: '3' },
    { title: 'Moro', value: '4' },
    { title: 'Palawano', value: '5' },
];


const employmentStatusOptions = [
    { title: 'Regular / Permanent', value: 'Regular / Permanent' },
    { title: 'Probationary', value: 'Probationary' },
    { title: 'Casual', value: 'Casual' },
    { title: 'Contractual', value: 'Contractual' },
    { title: 'Temporary', value: 'Temporary' },
    { title: 'Part-time', value: 'Part-time' },
    { title: 'Full-time', value: 'Full-time' },
    { title: 'Self-Employed', value: 'Self-Employed' },
    { title: 'Unemployed', value: 'Unemployed' },
    { title: 'Retired', value: 'Retired' },
    { title: 'Student', value: 'Student' },
    { title: 'Housewife / Homemaker', value: 'Housewife / Homemaker' },
    { title: 'Overseas Foreign Worker', value: 'Overseas Foreign Worker' },
    { title: 'Volunteer', value: 'Volunteer' },
    { title: 'Disabled / Not able to work', value: 'Disabled / Not able to work' },
    { title: 'Job Order', value: 'Job Order' },
    { title: 'Apprentice', value: 'Apprentice' },
    { title: 'Intern', value: 'Intern' },
    { title: 'Consultant', value: 'Consultant' },
    { title: 'Business Owner', value: 'Business Owner' },
    { title: 'Farmer / Agricultural Worker', value: 'Farmer / Agricultural Worker' },
    { title: 'Fisherman', value: 'Fisherman' },
];

const philheatlhStatusTypes = [
    // Dependents / Others
    { title: "Member", value: "1" },
    { title: "Dependent", value: "0" },
];

const relationshipToMember = [
    { code: 'S', text: 'Self' },
    { code: 'H', text: 'Spouse' },
    { code: 'C', text: 'Child' },
    { code: 'P', text: 'Parent' },
    { code: 'B', text: 'Sibling' },
    { code: 'O', text: 'Other' }
];

// ── Blood types ──────────────────────────────
const bloodTypes = [
    { label: 'A+', value: 'A+' },
    { label: 'A-', value: 'A-' },
    { label: 'B+', value: 'B+' },
    { label: 'B-', value: 'B-' },
    { label: 'AB+', value: 'AB+' },
    { label: 'AB-', value: 'AB-' },
    { label: 'O+', value: 'O+' },
    { label: 'O-', value: 'O-' },
];

// ── Philippine Ethnicities (alphabetical, INT codes) ──
const ethnicities = [
    { code: 1, text: 'Agta' },
    { code: 2, text: 'Aita' },
    { code: 3, text: 'Aklano' },
    { code: 4, text: 'Aklanon' },
    { code: 5, text: 'Ata' },
    { code: 6, text: 'Ati' },
    { code: 7, text: 'Badjao' },
    { code: 8, text: 'Bagobo' },
    { code: 9, text: 'Balangao' },
    { code: 10, text: 'Bontoc' },
    { code: 11, text: 'Bugkalot (Ilongot)' },
    { code: 12, text: 'Bukidnon' },
    { code: 13, text: 'Cebuano' },
    { code: 14, text: 'Chinese-Filipino' },
    { code: 15, text: 'Davaweno' },
    { code: 16, text: 'Gaddang' },
    { code: 17, text: 'Higaonon' },
    { code: 18, text: 'Hiligaynon' },
    { code: 19, text: 'Ibaloi' },
    { code: 20, text: 'Ifugao' },
    { code: 21, text: 'Igorot' },
    { code: 22, text: 'Ilocano' },
    { code: 23, text: 'Ilonggo' },
    { code: 24, text: 'Isnag' },
    { code: 25, text: 'Itawes' },
    { code: 26, text: 'Ivatan' },
    { code: 27, text: 'Kaagan' },
    { code: 28, text: 'Kagayanen' },
    { code: 29, text: 'Kalagan' },
    { code: 30, text: 'Kalinga' },
    { code: 31, text: 'Kamayo' },
    { code: 32, text: 'Kapampangan' },
    { code: 33, text: 'Kankanaey' },
    { code: 34, text: 'Karao' },
    { code: 35, text: 'Kawayan' },
    { code: 36, text: 'Lambangian' },
    { code: 37, text: 'Lanao' },
    { code: 38, text: 'Lumad' },
    { code: 39, text: 'Maguindanao' },
    { code: 40, text: 'Mamanwa' },
    { code: 41, text: 'Mandaya' },
    { code: 42, text: 'Mangyan' },
    { code: 43, text: 'Maranao' },
    { code: 44, text: 'Matigsalog' },
    { code: 45, text: 'Meranaw' },
    { code: 46, text: 'Negrito' },
    { code: 47, text: 'Obo Manobo' },
    { code: 48, text: 'Palawano' },
    { code: 49, text: 'Pangasinense' },
    { code: 50, text: 'Pulangiyen' },
    { code: 51, text: 'Sama' },
    { code: 52, text: 'Subanen' },
    { code: 53, text: 'Sugbuanon' },
    { code: 54, text: 'Suludnon' },
    { code: 55, text: 'T\'boli' },
    { code: 56, text: 'Tagalog' },
    { code: 57, text: 'Tagbanua' },
    { code: 58, text: 'Tausug' },
    { code: 59, text: 'Ternate' },
    { code: 60, text: 'Tiruray' },
    { code: 61, text: 'Ubo Manobo' },
    { code: 62, text: 'Visayan' },
    { code: 63, text: 'Waray' },
    { code: 64, text: 'Yakan' },
    { code: 99, text: 'Other / Not listed' },
];


// // same as patient tick
// const sameAsPatient = ref(false);

// function applyPatientName() {
//     if (sameAsPatient.value) {
//         profileformp.value.pMemberFname = profileformp.value.pat_fname || "";
//         profileformp.value.pMemberMname = profileformp.value.pat_mname || "";
//         profileformp.value.pMemberLname = profileformp.value.pat_lname || "";
//         profileformp.value.pMemberBdate = profileformp.value.pat_birthDate || "";
//     }
// }


// country list
const nationalityList = ref([]);

// Fetch countries
async function fetchCountries() {
    try {
        const response = await axiosIns.get('/api/tele/countries');
        // Map the data to convert num_code to string
        nationalityList.value = response.data.data
            .map(country => ({
                ...country,
                num_code: country.num_code.toString()
            }))
            .sort((a, b) => a.en_short_name.localeCompare(b.en_short_name));
    } catch (error) {
        console.error('Error fetching countries:', error);
    }
}


// region list
const regionList = ref([]);

// Fetch region
async function fetchRegions() {
    try {
        const response = await axiosIns.get('/api/tele/regions');
        // Sort the data alphabetically, just in case
        regionList.value = response.data.data.sort((a, b) => a.reg_desc.localeCompare(b.reg_desc));
    } catch (error) {
        console.error('Error fetching regions:', error);
    }
}

// city list
const cityList = ref([]);

// Fetch city
async function fetchCities() {
    try {
        const response = await axiosIns.get('/api/tele/cities');
        // Convert zipcode to string, then sort alphabetically
        cityList.value = response.data.data
            .map(city => ({
                ...city,
                zipcode: city.zipcode?.toString() || ''
            }))
            .sort((a, b) => a.muni_name.localeCompare(b.muni_name));
    } catch (error) {
        console.error('Error fetching cities:', error);
    }
}

// province list
const provinceList = ref([]);

// Fetch province
async function fetchProvince() {
    try {
        const response = await axiosIns.get('/api/tele/provinces');
        // Sort the data alphabetically, just in case
        provinceList.value = response.data.data.sort((a, b) => a.prov_name.localeCompare(b.prov_name));
    } catch (error) {
        console.error('Error fetching provinces:', error);
    }
}

// barangay list
const barangayList = ref([]);

// Fetch barangay
async function fetchBarangay() {
    try {
        const response = await axiosIns.get('/api/tele/barangays');
        // Map to convert brg_psgc to string, then sort alphabetically
        barangayList.value = response.data.data
            .map(barangay => ({
                ...barangay,
                brg_psgc: barangay.brg_psgc?.toString() || ''
            }))
            .sort((a, b) => a.brg_name.localeCompare(b.brg_name));
    } catch (error) {
        console.error('Error fetching barangays:', error);
    }
}


watch(
    () => props.patient,
    (newVal) => {
        Object.assign(profileformp.value, newVal);
    },
    { immediate: true }
);


async function fetchPatientProfile(patientId) {
    try {

        // Fetch patient profile
        const response = await axiosIns.get(`/api/patients/${patientId}`);
        const data = response.data.data ?? response.data; // handle wrapped responses

        if (!data) {
            console.warn("⚠️ No patient data found for ID:", patientId);
            errorMessage.value = "Patient profile not found.";
            isError.value = true;
            return;
        }

        // Clone all fields into profileformp.value
        profileformp.value = { ...data };
        loadedPatient = { ...data };
        canEdit.value = !!response.data.can_edit;

        // console.log("✅ Patient profile loaded:", profileformp.value);

        successMessage.value = "Patient profile loaded successfully!";
        isSuccess.value = true;

    } catch (error) {
        console.error("❌ Error fetching patient profile:", error);
        errorMessage.value = "Failed to load patient profile.";
        isError.value = true;
    }
}

async function saveChanges() {
    try {
        isSaving.value = true;

        // Vuetify validation
        const { valid } = await patientpform.value.validate();
        if (!valid) {
            errorMessage.value = "Please correct the errors before saving.";
            isError.value = true;
            return;
        }

        // Custom required validation (empty or N/A)
        for (const key in requiredFields) {
            const value = profileformp.value[key];

            if (!value || value === "" || value === null) {
                isError.value = true;
                errorMessage.value = `${requiredFields[key]} is required.`;
                return;
            }
        }

        // Build FormData
        const formData = new FormData();
        for (const key in profileformp.value) {
            if (key === 'pat_image') continue; // handled separately below
            if (profileformp.value[key] != null) {
                formData.append(key, profileformp.value[key]);
            }
        }

        // File input — only append if a new file was selected
        if (profileformp.value.pat_image instanceof File) {
            formData.append("pat_image", profileformp.value.pat_image);
        }

        await axiosIns.post("/api/patients/store-or-update", formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });

        successMessage.value = "Patient information saved successfully!";
        isSuccess.value = true;

        emit("updated");
        emit("close");
        isEditing.value = false;

    } catch (error: any) {
        console.error("❌ Error saving patient:", error);
        errorMessage.value = error.response?.data?.message ?? "Failed to save patient information.";
        isError.value = true;
    } finally {
        isSaving.value = false;
        emit("editing-changed", false);
    }
}

function cancelEdit() {
    // Restore original patient data to discard unsaved changes
    profileformp.value = { ...loadedPatient };
    previewUrl.value = null;
    isEditing.value = false;
    emit("editing-changed", false);
}

//picture test
const previewUrl = ref<string | null>(null);

function onImageSelected(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    // Assign the uploaded file
    profileformp.value.pat_image = file;

    // Mark as uploaded
    profileformp.value.uploaded = "1";

    //Set current date in YYYY-MM-DD format
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    profileformp.value.date_uploaded = `${yyyy}-${mm}-${dd}`;

    // Preview logic
    const reader = new FileReader();
    reader.onload = () => {
        previewUrl.value = reader.result as string;
    };
    reader.readAsDataURL(file);
}


//lock fields
const isEditing = ref(false);
// From the API with the record: only the facility that added the patient (or an admin)
const canEdit = ref<boolean>();

onMounted(async () => {
    fetchPatientProfile(profileformp.value.id);
    fetchCountries();
    fetchRegions();
    fetchCities();
    fetchBarangay();
    fetchProvince();
})

const toUpperCase = (field: string) => {
    if (field in profileformp.value) {
        profileformp.value[field] = profileformp.value[field]?.toUpperCase();
    }
};

const requiredValidator = (v) => !!v || 'This field is required'

const requiredFields: Record<string, string> = {
    prefix_code: "Prefix",
    pat_fname: "First Name",
    pat_mname: "Middle Name",
    pat_lname: "Last Name",
    sex_code: "Sex",
    pat_birthDate: "Birth Date",

    // fsNumber is not enforced: it is not always known at registration.
    // PCB_nhts (PhilHealth Primary Care Benefit) is deliberately absent: the
    // system is not integrated with PhilHealth yet, so it cannot be required.

    regcode: "Region",
    provcode: "Province",
    citycode: "City/Municipality",
    bgycode: "Barangay",
};

//income formatting
const displayIncome = ref("");

watch(
    () => profileformp.value.monthly_income,
    (val) => {
        displayIncome.value = formatNumber(val);
    },
    { immediate: true }
);

function formatWithCommas(e: any) {
    let val = e.target.value;

    // Remove everything except digits
    val = val.replace(/\D/g, "");

    // Save raw number to model
    profileformp.value.monthly_income = val;

    // Add commas for display
    displayIncome.value = formatNumber(val);
}

function formatNumber(val: string) {
    if (!val) return "";
    return Number(val).toLocaleString("en-US");
}

function generateAddress() {
    const parts = [
        profileformp.value.fhNumber,
        profileformp.value.pat_str,
        barangayList.value.find(b => b.brg_psgc === profileformp.value.bgycode)?.brg_name,
        cityList.value.find(c => c.zipcode === profileformp.value.citycode)?.muni_name,
        provinceList.value.find(p => p.prov_code === profileformp.value.provcode)?.prov_name,
        regionList.value.find(r => r.reg_code === profileformp.value.regcode)?.reg_desc,
        profileformp.value.zipcode,
    ];

    profileformp.value.patient_address = parts
        .filter(Boolean)
        .join(', ')
        .toUpperCase();
}

watch(
    () => [
        profileformp.value.fhNumber,
        profileformp.value.pat_str,
        profileformp.value.bgycode,
        profileformp.value.citycode,
        profileformp.value.provcode,
        profileformp.value.regcode,
        profileformp.value.zipcode,
    ],
    () => {
        if (isEditing.value) generateAddress();
    }
);

watch(
    () => [profileformp.value.nationality, profileformp.value.country_code],
    () => {
        if (!profileformp.value.nationality) profileformp.value.nationality = '608';
        if (!profileformp.value.country_code) profileformp.value.country_code = '608';
    },
    { immediate: true }
);
</script>
<template>
    <VCard>
        <VForm ref="patientpform">
            <VTooltip v-if="isEditing == true" text="Save" location="top">
                <template #activator="{ props }">
                    <VBtn v-bind="props" variant="tonal" color="success" icon="tabler-device-floppy" size="48"
                        class="fab-fixed-botr" @click="saveChanges" />
                </template>
            </VTooltip>
            <VTooltip v-if="isEditing == true" text="Cancel" location="top">
                <template #activator="{ props }">
                    <VBtn v-bind="props" variant="tonal" color="error" icon="tabler-x" size="48"
                        class="fab-fixed-botr mr-15" @click="cancelEdit" />
                </template>
            </VTooltip>
            <VTooltip v-if="isEditing == false && canEdit" text="Edit" location="top">
                <template #activator="{ props }">
                    <VBtn v-bind="props" variant="tonal" color="success" icon="tabler-edit" size="48"
                        class="fab-fixed-botr" rounded @click="isEditing = true" />
                </template>
            </VTooltip>
            <VCol cols="12" sm>
                <VRow>
                    <VCol cols="12" sm class="text-h4">
                        Patient Profile
                    </VCol>
                </VRow>
                <VAlert v-if="canEdit === false" type="info" variant="tonal" density="compact" icon="tabler-eye" class="my-3">
                    View only. The facility that added this patient can change these details.
                </VAlert>
                <VRow v-if="previewUrl">
                    <VCol cols="12" sm class="d-flex justify-center">
                        <VAvatar size="200" class="mx-auto elevation-1 avatar-border-blue" rounded="lg" variant="tonal">
                            <img :src="previewUrl" alt="Preview"
                                style="width: 100%; height: 100%; object-fit: contain; object-position: center;"
                                :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                        </VAvatar>
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VFileInput label="Upload Photo" accept="image/*" capture="environment"
                            @change="onImageSelected" variant="outlined" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>


                <!-- Master & Temporary IDs -->
                <!-- <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.master_patient_perm_id" label="Master Patient Permanent ID:" :readonly="!isEditing" :class="{'custom-disabled': !isEditing}" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_temp_id" label="Temporary Patient ID:" :readonly="!isEditing" :class="{'custom-disabled': !isEditing}" />
                    </VCol>
                </VRow> -->

                <!-- Name Details -->
                <VRow class="mt-5">
                    <VCol cols="12" md="3">
                        <VSelect v-model="profileformp.prefix_code" :items="[
                            { title: 'Mr.', value: 'Mr.' },
                            { title: 'Ms.', value: 'Ms.' },
                            { title: 'Mrs.', value: 'Mrs.' }]" variant="outlined" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Prefix: <span class="text-error text-lg">*</span></span></template>
                        </VSelect>
                    </VCol>
                    <VCol cols="12" md="6">
                        <VTextField v-model="profileformp.pat_fname" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('pat_fname'); }"
                            :rules="[requiredValidator]">
                            <template #label><span>First Name: <span
                                        class="text-error text-lg">*</span></span></template>
                        </VTextField>
                    </VCol>
                    <VCol cols="12" md="3">
                        <VTextField v-model="profileformp.pat_mname" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('pat_mname'); }"
                            :rules="[requiredValidator]">
                            <template #label><span>Middle Name: <span
                                        class="text-error text-lg">*</span></span></template>
                        </VTextField>
                    </VCol>
                </VRow>
                <VRow class="mt-5">
                    <VCol cols="12" md="6">
                        <VTextField v-model="profileformp.pat_lname" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('pat_lname'); }"
                            :rules="[requiredValidator]">
                            <template #label><span>Last Name: <span
                                        class="text-error text-lg">*</span></span></template>
                        </VTextField>
                    </VCol>
                    <VCol cols="12" md="3">
                        <VTextField v-model="profileformp.suffix_code" label="Suffix (Jr., II, etc.):"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('suffix_code'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VSelect v-model="profileformp.sex_code" :items="[
                            { title: 'Male', value: 'Male' },
                            { title: 'Female', value: 'Female' }]" variant="outlined" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Sex: <span class="text-error text-lg">*</span></span></template>
                        </VSelect>
                    </VCol>
                </VRow>

                <!-- Sex, Birth, Civil Status -->
                <VRow class="mt-5">
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_birthDate" type="date" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Birth Date: <span
                                        class="text-error text-lg">*</span></span></template>
                        </VTextField>
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_birthplace" label="Birthplace:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('pat_birthplace'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VSelect v-model="profileformp.civil_stat_code" :items="civilStatusOptions"
                            label="Civil Status:" item-title="title" item-value="value" variant="outlined" clearable
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- Maiden Name (if married female) -->
                <div v-if="['Mrs.', 'Mrs'].includes(profileformp.prefix_code) || (profileformp.sex_code === 'Female' && profileformp.civil_stat_code === '1')"
                    class="mt-3 mb-1" style="color:#1976d2">If Married(Spouse):
                </div>
                <VRow
                    v-if="['Mrs.', 'Mrs'].includes(profileformp.prefix_code) || (profileformp.sex_code === 'Female' && profileformp.civil_stat_code === '1')">
                    `
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.maiden_middlename" label="Maiden Middle Name:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('maiden_middlename'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.maiden_lastname" label="Maiden Last Name:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('maiden_lastname'); }" />
                    </VCol>
                </VRow>

                <!-- Education & Occupation -->
                <VRow>
                    <VCol cols="12" sm>
                        <VSelect v-model="profileformp.educattainment" :items="educationalAttainments"
                            label="Educational Attainment:" item-title="text" item-value="code" clearable
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VSelect v-model="profileformp.occupation_code" label="Employment Status:"
                            :items="employmentStatusOptions" item-title="title" item-value="value" variant="outlined"
                            clearable :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.occupation_sp" label="Specific Occupation:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('occupation_sp'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.date_of_effectivity" label="Date of Effectivity:" type="date"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- Employer & Income -->
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.enlist_date" label="Date of Enlisted:" type="date"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.phic_employer_name" label="Name of Employer:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('phic_employer_name'); }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.phic_employer_no" label="Employer PHIC No.:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('phic_employer_no'); }" />
                    </VCol>
                    <VCol cols="12" md="3">
                        <VTextField v-model="displayIncome" label="Monthly Income:" prefix="₱" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="formatWithCommas" />
                    </VCol>
                    <VCol cols="12" md="3">
                        <VAutocomplete v-model="profileformp.nationality" :items="nationalityList"
                            item-title="nationality" item-value="num_code" label="Nationality:" outlined hide-details
                            clearable persistent-hint :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- Tax / Religion / Ethnicity -->
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField type="number" v-model="profileformp.tax_id_num" label="TIN No.:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.religion_code" :items="religions" label="Religion:"
                            item-title="text" item-value="code" clearable autocomplete :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" md="5">
                        <VCheckbox v-model="profileformp.IndigenousGroup" label="Indigenous Group Member" hide-details
                            density="compact" :true-value="'1'" :false-value="'0'" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VAutocomplete v-model="profileformp.ethnic_code" :items="ethnicities" label="Ethnicity:"
                            item-title="text" item-value="code" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="3">
                        <VSelect v-model="profileformp.bloodtype_code" :items="bloodTypes" label="Blood Type:"
                            item-title="label" item-value="value" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- Mother's Info -->
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.mot_fname" label="Mother’s First Name:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('mot_fname'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.mot_mname" label="Mother’s Middle Name:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('mot_mname'); }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.mot_lname" label="Mother’s Last Name:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('mot_lname'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.mot_birthdate" label="Mother’s Birthdate:" type="date"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- Household / Family Information -->
                <VRow>
                    <VCol cols="12" md="4">
                        <VTextField v-model="profileformp.family_member_code" label="Family Member Code"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>

                    <VCol cols="12" md="8">
                        <VTextField v-model="profileformp.family_member_sp" label="Family Member (Specify)"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('family_member_sp'); }" />
                    </VCol>
                </VRow>

                <VRow>
                    <VCol cols="12" md="3">
                        <VCheckbox v-model="profileformp.PCB_nhts" label="PCB Eligible" hide-details density="compact"
                            :true-value="'1'" :false-value="'0'" class="ml-3" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="5">
                        <VCheckbox v-model="profileformp.cct_nhts" label="Pantawid Pamilya Member" hide-details
                            density="compact" :true-value="'1'" :false-value="'0'" class="ml-3" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VCheckbox v-model="profileformp.nhts" label="DSWD 4Ps Member" hide-details density="compact"
                            :true-value="'1'" :false-value="'0'" class="ml-3" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <VRow class="mt-5">
                    <VCol cols="12" md="4">
                        <VTextField v-model="profileformp.hhnumber" label="4Ps Household Number" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VTextField v-model="profileformp.fsNumber" label="Family Serial Number"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VTextField v-model="profileformp.Patient_Type" label="Patient Type" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('Patient_Type'); }" />
                    </VCol>
                </VRow>

                <!-- Address -->
                <VRow>
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.country_code" :items="nationalityList"
                            item-title="en_short_name" item-value="num_code" label="Country:" outlined hide-details
                            clearable persistent-hint :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.fhNumber" label="House No./Lot/Bldg:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('fhNumber'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_str" label="Street:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('pat_str'); }" />
                    </VCol>
                </VRow>
                <VRow class="mt-5">
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.regcode" :items="regionList" item-title="reg_desc"
                            item-value="reg_code" outlined hide-details clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Region: <span class="text-error text-lg">*</span></span></template>
                        </VAutocomplete>
                    </VCol>
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.provcode" :items="provinceList" item-title="prov_name"
                            item-value="prov_code" outlined hide-details clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Province: <span class="text-error text-lg">*</span></span></template>
                        </VAutocomplete>
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.citycode" :items="cityList" item-title="muni_name"
                            item-value="zipcode" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Municipality/City: <span
                                        class="text-error text-lg">*</span></span></template>
                        </VAutocomplete>
                    </VCol>
                    <VCol cols="12" sm>
                        <VAutocomplete v-model="profileformp.bgycode" :items="barangayList" item-title="brg_name"
                            item-value="brg_psgc" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" :rules="[requiredValidator]">
                            <template #label><span>Barangay: <span class="text-error text-lg">*</span></span></template>
                        </VAutocomplete>
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField type="number" v-model="profileformp.zipcode" label="ZIP Code:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.patient_address" label="Complete Address:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                            @input="() => { toUpperCase('patient_address'); }" />
                        <div v-if="isEditing">
                            <VBtn size="small" variant="text" color="primary" prepend-icon="tabler-refresh"
                                @click="generateAddress">
                                Auto-fill from address fields
                            </VBtn>
                        </div>
                    </VCol>
                </VRow>

                <!-- Contact -->
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_email" label="Email Address:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" @input="() => { toUpperCase('pat_email'); }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField type="number" v-model="profileformp.pat_mobile" label="Mobile Number:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField type="number" v-model="profileformp.pat_landline" label="Landline:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>

                <!-- PhilHealth Info -->
                <VRow>
                    <VCol cols="12" sm>
                        <VCheckbox v-model="profileformp.phic_member" label="PhilHealth Member" hide-details
                            density="compact" :true-value="'1'" :false-value="'0'" class="ml-3" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm>
                        <VTextField v-model="profileformp.pat_philhealth" label="PhilHealth ID.:" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VTextField v-model="profileformp.phil_sub_code" label="Philhealth Subcode"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VSelect v-model="profileformp.philhealth_status_code" :items="philheatlhStatusTypes"
                            label="PhilHealth Type:" item-title="title" item-value="value" variant="outlined" clearable
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VSelect v-model="profileformp.type_of_membership" label="PhilHealth Category:" :items="[
                            { title: 'Direct Contributor', value: 'Direct Contributor' },
                            { title: 'Indirect Contributors', value: 'Indirect Contributors' }
                        ]" item-title="title" item-value="value" variant="outlined" clearable :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" md="4">
                        <VSelect v-model="profileformp.phic_stat" label="Philhealth Status" :items="[
                            { title: 'Active', value: '1' },
                            { title: 'Inactive', value: '0' }]" item-title="title" item-value="value"
                            variant="outlined" clearable :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
                <!-- <VRow>
                <VCol cols="12" sm>
                    <VCheckbox v-model="sameAsPatient" label="Member Name as Patient Name" density="compact"
                        @change="applyPatientName" :readonly="!isEditing" :class="{'custom-disabled': !isEditing}"  />
                </VCol>
            </VRow> -->

                <div v-if="profileformp.philhealth_status_code === '0'" class="mt-3 mb-1" style="color:#1976d2">If
                    Dependent:
                </div>
                <VRow v-if="profileformp.philhealth_status_code === '0'">
                    <VCol cols="12" sm>
                        <VRow>
                            <VCol cols="12" md="6">
                                <VSelect v-model="profileformp.pDependentType_code" :items="relationshipToMember"
                                    label="Relationship to Member:" item-title="text" item-value="code"
                                    variant="outlined" clearable :readonly="!isEditing"
                                    :class="{ 'custom-disabled': !isEditing }" />
                            </VCol>
                            <VCol cols="12" md="6">
                                <VTextField v-model="profileformp.pMemberFname" label="Member First Name:"
                                    :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                                    @input="() => { toUpperCase('pMemberFname'); }" />
                            </VCol>
                        </VRow>
                        <VRow>
                            <VCol cols="12" md="">
                                <VTextField v-model="profileformp.pMemberMname" label="Member Middle Name:"
                                    :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                                    @input="() => { toUpperCase('pMemberMname'); }" />
                            </VCol>
                            <VCol cols="12" md="6">
                                <VTextField v-model="profileformp.pMemberLname" label="Member Last Name:"
                                    :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                                    @input="() => { toUpperCase('pMemberLname'); }" />
                            </VCol>
                        </VRow>
                        <VRow v-if="profileformp.philhealth_status_code === '0'">
                            <VCol cols="12" md="6">
                                <VTextField type="date" v-model="profileformp.pMemberBdate" label="Member Birth Date:"
                                    :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                            </VCol>
                            <VCol cols="12" sm>
                                <VTextField v-model="profileformp.pMemberSuffix" label="Member Suffix"
                                    :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }"
                                    @input="() => { toUpperCase('pMemberSuffix'); }" />
                            </VCol>
                            <VCol cols="12" sm>
                                <VSelect v-model="profileformp.pMemberSex" label="Member Sex" :items="[
                                    { title: 'Male', value: '0' },
                                    { title: 'Female', value: '1' }]"
                                        item-title="title" item-value="value" variant="outlined" clearable
                                        :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                            </VCol>
                        </VRow>
                    </VCol>
                </VRow>
                <VRow>
                    <VCol cols="12" sm>
                        <VTextField type="date" v-model="profileformp.PHIEsubmitted_date" label="PHIE Submit Date:"
                            :readonly="!isEditing" :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                    <VCol cols="12" sm class="d-flex">
                        <VCheckbox v-model="profileformp.validated" label="Validated" hide-details density="compact"
                            :true-value="'1'" :false-value="'0'" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                        <VCheckbox v-model="profileformp.PHIESYNC" label="Synced" hide-details density="compact"
                            :true-value="'1'" :false-value="'0'" class="ml-3" :readonly="!isEditing"
                            :class="{ 'custom-disabled': !isEditing }" />
                    </VCol>
                </VRow>
            </VCol>
        </VForm>
    </VCard>
</template>
