import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Modal,
  Image,
  Alert,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { MaterialIcons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { supabase } from "../../supabaseClient";

// ==================== HELPER FUNCTIONS ====================
const removeUndefinedValues = (obj) => {
  if (!obj || typeof obj !== "object") return obj;

  const cleanObj = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null) {
      cleanObj[key] =
        value === Object(value) ? removeUndefinedValues(value) : value;
    }
  }
  return cleanObj;
};

const standardizeQuestionFormat = (questions) => {
  if (!Array.isArray(questions)) {
    if (questions && typeof questions === "object") {
      return Object.values(questions);
    }
    return [];
  }
  return questions;
};

// ==================== OPTIONS PRESERVATION FUNCTION ====================
const preserveOptionsArray = (options) => {
  if (!options) return [];

  if (Array.isArray(options)) {
    return options.map((opt) =>
      opt === null || opt === undefined ? "" : String(opt),
    );
  }

  if (typeof options === "object") {
    const optionsObj = options;
    const numericKeys = Object.keys(optionsObj)
      .map((key) => parseInt(key))
      .filter((key) => !isNaN(key));

    if (numericKeys.length === 0) return [];

    const maxIndex = Math.max(...numericKeys);
    const result = new Array(maxIndex + 1).fill("");

    Object.entries(optionsObj).forEach(([key, value]) => {
      const index = parseInt(key);
      if (!isNaN(index) && index <= maxIndex) {
        result[index] =
          value === null || value === undefined ? "" : String(value);
      }
    });

    return result;
  }

  if (typeof options === "string") {
    try {
      const parsed = JSON.parse(options);
      return preserveOptionsArray(parsed);
    } catch (e) {
      return [options];
    }
  }

  return [];
};

// ==================== FIXED: VALIDATE AT LEAST ONE REQUIRED QUESTION ====================
const validateAtLeastOneRequired = (questions) => {
  const hasRequired = questions.some((q) => q.isRequired === true);
  return hasRequired;
};

// ==================== FIXED: DUPLICATE QUESTION FUNCTION ====================
const addDuplicateQuestionToSurvey = (questions) => {
  console.log("🔄 Adding duplicate question...");

  if (questions.length < 1) {
    console.log("❌ Not enough questions to add duplicate");
    return { questions, duplicateQuestionIds: [] };
  }

  const eligibleQuestions = questions.filter((q) => {
    if (q.isDuplicate || q.isAttentionCheck) return false;

    if (!q.isRequired) {
      console.log("❌ Question not required, skipping:", q.questionText);
      return false;
    }

    if (!["multiple_choice", "checkboxes", "dropdown"].includes(q.questionType))
      return false;

    if (!q.questionText || q.questionText.trim().length < 3) return false;

    if (!q.options) return false;

    const optionsArray = preserveOptionsArray(q.options);

    return optionsArray.length >= 2;
  });

  if (eligibleQuestions.length === 0) {
    console.log("⚠️ No eligible REQUIRED questions for duplication");

    Alert.alert(
      "Cannot Add Duplicate",
      "Duplicate question banane ke liye kam se kam 1 REQUIRED multiple choice question hona chahiye.\n\nKisi question ko REQUIRED karein ya pehle question add karein.",
      [{ text: "OK" }],
    );

    return { questions, duplicateQuestionIds: [] };
  }

  console.log(
    `📈 Found ${eligibleQuestions.length} eligible REQUIRED questions`,
  );

  const randomIndex = Math.floor(Math.random() * eligibleQuestions.length);
  const originalQuestion = { ...eligibleQuestions[randomIndex] };

  console.log(
    "✅ Selected REQUIRED question for duplication:",
    originalQuestion.questionText,
  );

  const originalOptions = preserveOptionsArray(originalQuestion.options);

  const duplicateId = `dup_${originalQuestion.id}_${Date.now()}`;

  const duplicateQuestion = {
    ...originalQuestion,
    id: duplicateId,
    questionText: originalQuestion.questionText,
    questionType: originalQuestion.questionType,
    isDuplicate: true,
    originalQuestionId: String(originalQuestion.id),
    originalQuestionText: originalQuestion.questionText,
    isRequired: true,
    options: [...originalOptions],
    isHiddenFromCreator: false,
  };

  const insertPosition = 1 + Math.floor(Math.random() * (questions.length - 1));

  console.log(`📍 Inserting duplicate at position ${insertPosition + 1}`);

  const updatedQuestions = [...questions];
  updatedQuestions.splice(insertPosition, 0, duplicateQuestion);

  const duplicateQuestionIds = [
    {
      originalQuestionId: String(originalQuestion.id),
      duplicateQuestionId: duplicateId,
      originalQuestionText: originalQuestion.questionText,
      duplicateQuestionText: duplicateQuestion.questionText,
      questionType: originalQuestion.questionType,
      insertPosition: insertPosition,
      createdAt: new Date().toISOString(),
    },
  ];

  console.log("✅ Duplicate question added (REQUIRED)");

  return {
    questions: updatedQuestions,
    duplicateQuestionIds,
  };
};

// ==================== FIXED: ATTENTION CHECK FUNCTION ====================
// ==================== UPDATED: ATTENTION CHECK FUNCTION ====================
// ==================== FIXED: ATTENTION CHECK FUNCTION (Only question types changed) ====================
const addAttentionCheckQuestion = (questions) => {
  console.log("🎯 Adding attention check question with proper spacing...");

  if (questions.length < 3) {
    console.log("❌ Not enough questions for attention check (min 3 required)");
    return { questions, attentionCheckInfo: null };
  }

  const eligibleQuestions = questions.filter((q) => {
    if (q.isDuplicate || q.isAttentionCheck) return false;

    if (!q.isRequired) {
      console.log("❌ Question not required, skipping:", q.questionText);
      return false;
    }

    // ✅ ONLY CHANGE: Allow ALL question types EXCEPT short_answer and long_answer
    // Original code only allowed ["multiple_choice", "checkboxes", "dropdown"]
    if (q.questionType === "short_answer" || q.questionType === "long_answer") {
      console.log("❌ Skipping short/long answer question:", q.questionText);
      return false;
    }

    if (!q.questionText || q.questionText.trim().length < 3) return false;

    // For question types that need options
    if (["multiple_choice", "checkboxes", "dropdown", "linear_scale", "rating"].includes(q.questionType)) {
      if (!q.options) return false;
      const optionsArray = preserveOptionsArray(q.options);
      if (optionsArray.length < 2) return false;
    }
    
    // For question types without options (date, time, email, phone, file_upload, etc.)
    // They don't need options validation
    
    return true;
  });

  if (eligibleQuestions.length === 0) {
    console.log("⚠️ No eligible REQUIRED questions for attention check");
    return { questions, attentionCheckInfo: null };
  }

  console.log(
    `📈 Found ${eligibleQuestions.length} eligible REQUIRED questions`,
  );

  const randomIndex = Math.floor(Math.random() * eligibleQuestions.length);
  const originalQuestion = { ...eligibleQuestions[randomIndex] };

  console.log(
    "✅ Selected REQUIRED question for attention check:",
    originalQuestion.questionText,
    "Type:",
    originalQuestion.questionType,
  );

  const originalIndexInMain = questions.findIndex(
    (q) => q.id === originalQuestion.id,
  );

  console.log(`🎯 Original question at position: ${originalIndexInMain + 1}`);

  // Keep original options handling exactly as before
  const originalOptions = preserveOptionsArray(originalQuestion.options);

  const attentionCheckId = `attn_${originalQuestion.id}_${Date.now()}`;

  const attentionCheckQuestion = {
    ...originalQuestion,
    id: attentionCheckId,
    questionText: originalQuestion.questionText,
    isAttentionCheck: true,
    originalQuestionId: String(originalQuestion.id),
    originalQuestionText: originalQuestion.questionText,
    isRequired: true,
    options: [...originalOptions],
    isHiddenFromCreator: false,
  };

  // ⚠️ IMPORTANT: ALL SPACING/GAP LOGIC BELOW REMAINS EXACTLY AS BEFORE
  // No changes to position calculation, gap logic, or insertion logic

  const validPositions = [];

  for (let i = 1; i <= questions.length; i++) {
    if (
      i === originalIndexInMain ||
      i === originalIndexInMain + 1 ||
      i === originalIndexInMain - 1
    ) {
      console.log(`❌ Position ${i} is adjacent or same (gap too small)`);
      continue;
    }
    validPositions.push(i);
    console.log(
      `✅ Position ${i} is valid (gap of ${Math.abs(i - originalIndexInMain)} questions)`,
    );
  }

  if (validPositions.length === 0) {
    console.log(
      "⚠️ No positions with full gap, trying with at least adjacent allowed",
    );
    for (let i = 1; i <= questions.length; i++) {
      if (i === originalIndexInMain) continue;
      validPositions.push(i);
      console.log(`⚠️ Fallback: Position ${i} is valid (may be adjacent)`);
    }
  }

  let insertPosition;
  if (validPositions.length > 0) {
    insertPosition =
      validPositions[Math.floor(Math.random() * validPositions.length)];
  } else {
    insertPosition = Math.min(
      questions.length,
      Math.max(1, originalIndexInMain + 2),
    );
    console.log(`⚠️ Emergency fallback: Position ${insertPosition}`);
  }

  const gapSize = Math.abs(insertPosition - originalIndexInMain);
  console.log(
    `📍 Inserting attention check at position ${insertPosition + 1} (${insertPosition >= originalIndexInMain ? "after" : "before"} original with ${gapSize} question gap)`,
  );

  if (gapSize < 1) {
    console.log(`❌ ERROR: Gap size ${gapSize} is less than 1! Fixing...`);
    if (originalIndexInMain > 1) {
      insertPosition = originalIndexInMain - 2;
    } else {
      insertPosition = originalIndexInMain + 2;
    }
    insertPosition = Math.max(1, Math.min(questions.length, insertPosition));
    console.log(
      `✅ Fixed: New position ${insertPosition + 1} with gap ${Math.abs(insertPosition - originalIndexInMain)}`,
    );
  }

  const updatedQuestions = [...questions];
  updatedQuestions.splice(insertPosition, 0, attentionCheckQuestion);

  const attentionCheckInfo = {
    originalQuestionId: String(originalQuestion.id),
    attentionCheckQuestionId: attentionCheckId,
    originalQuestionText: originalQuestion.questionText,
    originalPosition: originalIndexInMain,
    insertPosition: insertPosition,
    gapSize: Math.abs(insertPosition - originalIndexInMain),
    timestamp: new Date().toISOString(),
  };

  console.log(
    `🎉 Attention check added with gap of ${Math.abs(insertPosition - originalIndexInMain)} questions!`,
  );

  return {
    questions: updatedQuestions,
    attentionCheckInfo,
  };
};

// ==================== CONSTANTS ====================
const surveyCategories = [
  "Customer Feedback",
  "Market Research",
  "Employee Satisfaction",
  "Product Feedback",
  "Academic Research",
  "Event Feedback",
  "Healthcare Survey",
  "User Experience",
  "Brand Awareness",
  "Social Research",
];

const questionTypes = [
  {
    id: "multiple_choice",
    name: "Multiple Choice",
    icon: "radiobox-marked",
    description: "User selects one option",
  },
  {
    id: "checkboxes",
    name: "Checkboxes",
    icon: "checkbox-multiple-marked",
    description: "User can select multiple options",
  },
  {
    id: "short_answer",
    name: "Short Answer",
    icon: "text-short",
    description: "User enters short text",
  },
  {
    id: "long_answer",
    name: "Long Answer",
    icon: "text-long",
    description: "User enters detailed text",
  },
  {
    id: "dropdown",
    name: "Dropdown",
    icon: "menu-down",
    description: "User selects from dropdown",
  },
  {
    id: "linear_scale",
    name: "Linear Scale",
    icon: "format-list-numbered",
    description: "User rates on a scale",
  },
  {
    id: "rating",
    name: "Star Rating",
    icon: "star",
    description: "User gives star rating",
  },
  {
    id: "date",
    name: "Date",
    icon: "calendar",
    description: "User selects date",
  },
  { id: "time", name: "Time", icon: "clock", description: "User selects time" },
  {
    id: "file_upload",
    name: "File Upload",
    icon: "file-upload",
    description: "User uploads file",
  },
  {
    id: "email",
    name: "Email",
    icon: "email",
    description: "User enters email",
  },
  {
    id: "phone",
    name: "Phone Number",
    icon: "phone",
    description: "User enters phone",
  },
];

const genderOptions = ["Male", "Female", "Other", "Prefer not to say"];
const ageOptions = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
const maritalStatusOptions = [
  "Single",
  "Married",
  "Divorced",
  "Widowed",
  "Separated",
];
const educationOptions = [
  "Matric/O-Levels",
  "Intermediate/A-Levels",
  "Bachelors",
  "Masters",
  "PhD",
  "Other",
];

// ==================== EXPANDED MAJORS LIST (100+ majors) ====================
const MAJORS_LIST = [
  // Computer & IT
  "Computer Science",
  "Software Engineering",
  "Artificial Intelligence",
  "Data Science",
  "Cybersecurity",
  "Information Technology",
  "Computer Engineering",
  "Game Development",
  "Web Development",
  "Mobile App Development",
  "Cloud Computing",
  "Networking",
  "Database Systems",
  "Human-Computer Interaction",
  "Bioinformatics",
  
  // Engineering
  "Electrical Engineering",
  "Mechanical Engineering",
  "Civil Engineering",
  "Chemical Engineering",
  "Aerospace Engineering",
  "Biomedical Engineering",
  "Environmental Engineering",
  "Industrial Engineering",
  "Petroleum Engineering",
  "Mining Engineering",
  "Nuclear Engineering",
  "Robotics Engineering",
  "Telecommunications Engineering",
  "Automotive Engineering",
  "Structural Engineering",
  "Geotechnical Engineering",
  "Materials Engineering",
  "Textile Engineering",
  "Agricultural Engineering",
  "Food Engineering",
  
  // Business & Management
  "Business Administration (BBA/MBA)",
  "Accounting & Finance",
  "Marketing",
  "Human Resource Management",
  "Supply Chain Management",
  "Entrepreneurship",
  "International Business",
  "Project Management",
  "Hospitality Management",
  "Tourism Management",
  "Public Administration",
  "Business Analytics",
  "E-commerce",
  "Operations Management",
  "Risk Management",
  
  // Medical & Health Sciences
  "Medicine (MBBS/MD)",
  "Dentistry (BDS)",
  "Pharmacy (PharmD)",
  "Nursing",
  "Physiotherapy",
  "Public Health",
  "Nutrition & Dietetics",
  "Psychology",
  "Clinical Psychology",
  "Psychiatry",
  "Veterinary Medicine",
  "Medical Laboratory Technology",
  "Radiology",
  "Anesthesia Technology",
  "Optometry",
  "Speech Therapy",
  "Occupational Therapy",
  "Forensic Science",
  "Biotechnology",
  "Genetics",
  
  // Natural Sciences
  "Physics",
  "Chemistry",
  "Biology",
  "Mathematics",
  "Statistics",
  "Biochemistry",
  "Microbiology",
  "Molecular Biology",
  "Environmental Science",
  "Geology",
  "Astronomy",
  "Botany",
  "Zoology",
  "Ecology",
  
  // Social Sciences & Humanities
  "Economics",
  "Political Science",
  "International Relations",
  "Sociology",
  "Anthropology",
  "History",
  "Philosophy",
  "Geography",
  "Social Work",
  "Gender Studies",
  "Development Studies",
  "Criminology",
  
  // Law & Legal Studies
  "Law (LLB/LLM)",
  "Corporate Law",
  "Criminal Law",
  "International Law",
  "Constitutional Law",
  "Human Rights Law",
  
  // Arts & Design
  "Fine Arts",
  "Graphic Design",
  "Fashion Design",
  "Interior Design",
  "Architecture",
  "Urban Planning",
  "Animation",
  "Film & Television",
  "Theatre Arts",
  "Music",
  "Performing Arts",
  "Creative Writing",
  "Digital Media",
  
  // Media & Communication
  "Mass Communication",
  "Journalism",
  "Public Relations",
  "Advertising",
  "Digital Marketing",
  "Media Studies",
  "Broadcast Journalism",
  "Corporate Communication",
  
  // Education
  "Education",
  "Early Childhood Education",
  "Elementary Education",
  "Secondary Education",
  "Special Education",
  "Educational Leadership",
  "Curriculum Development",
  "TESOL/ESL",
  
  // Agriculture & Environmental
  "Agriculture",
  "Horticulture",
  "Forestry",
  "Fisheries",
  "Wildlife Management",
  "Climate Change",
  "Sustainable Development",
  
  // Others
  "Library Science",
  "Information Management",
  "Sports Science",
  "Physical Education",
  "Aviation Management",
  "Logistics",
  "Real Estate Management",
  "Fashion Merchandising",
  "Culinary Arts",
  "Other"
].sort();

// Pakistan cities list
const pakistanCities = [
  "Karachi",
  "Lahore",
  "Faisalabad",
  "Rawalpindi",
  "Gujranwala",
  "Peshawar",
  "Multan",
  "Hyderabad",
  "Islamabad",
  "Quetta",
  "Bahawalpur",
  "Sargodha",
  "Sialkot",
  "Sukkur",
  "Larkana",
  "Sheikhupura",
  "Rahim Yar Khan",
  "Jhang",
  "Dera Ghazi Khan",
  "Gujrat",
  "Mardan",
  "Kasur",
  "Mingora",
  "Nawabshah",
  "Sahiwal",
  "Okara",
  "Wah Cantonment",
  "Mirpur Khas",
  "Chiniot",
  "Kamoke",
  "Burewala",
  "Jhelum",
  "Sadiqabad",
  "Khanewal",
  "Hafizabad",
  "Muzaffargarh",
  "Abbottabad",
  "Mandi Bahauddin",
  "Kohat",
  "Jacobabad",
  "Shikarpur",
  "Khuzdar",
  "Pakpattan",
  "Bahawalnagar",
  "Turbat",
  "Gojra",
  "Muridke",
  "Jaranwala",
  "Chakwal",
  "Khushab",
  "Mianwali",
  "Dera Ismail Khan",
  "Swabi",
  "Charsadda",
  "Nowshera",
  "Haripur",
  "Mansehra",
  "Timargara",
  "Bannu",
  "Karak",
  "Lodhran",
  "Vehari",
  "Pakpattan",
  "Hasilpur",
  "Arifwala",
  "Tando Adam",
  "Tando Allahyar",
  "Tando Muhammad Khan",
  "Badin",
  "Tharparkar (Mithi)",
  "Umerkot",
  "Sanghar",
  "Khairpur",
  "Ghotki",
  "Kandhkot",
  "Kashmore",
  "Shahdadkot",
  "Qambar",
  "Dadu",
  "Jamshoro",
  "Moro",
  "Naushahro Feroze",
  "Mehar",
  "Ratodero",
  "Gambat",
  "Pano Aqil",
  "Rohri",
  "Khairpur Mir's",
  "Ranipur",
  "Daharki",
  "Ubauro",
  "Diplo",
  "Chhor",
  "Islamkot",
  "Khipro",
  "Mirpur Batoro",
  "Kunri",
  "Samaro",
  "Talhar",
  "Jati",
  "Keti Bandar",
  "Gharo",
  "Mirpur Sakro",
  "Jhudo",
  "Naukot",
  "Chachro",
  "Mithi",
  "Nagarparkar",
  "Kaloi",
  "Sohbatpur",
  "Jaffarabad",
  "Usta Muhammad",
  "Dera Allahyar",
  "Jhatpat",
  "Sibi",
  "Harnai",
  "Ziarat",
  "Loralai",
  "Mastung",
  "Kalat",
  "Nushki",
  "Kharan",
  "Washuk",
  "Panjgur",
  "Gwadar",
  "Pasni",
  "Ormara",
  "Jiwani",
  "Chaman",
  "Pishin",
  "Qilla Abdullah",
  "Qilla Saifullah",
  "Zhob",
  "Musakhel",
  "Barkhan",
  "Kohlu",
  "Dera Bugti",
  "Mithankot",
  "Rajanpur",
  "Rojhan",
  "Kot Addu",
  "Layyah",
  "Taunsa Sharif",
  "Alipur",
  "Jatoi",
  "Kot Momin",
  "Bhera",
  "Sillanwali",
  "Farooqabad",
  "Shahkot",
  "Nankana Sahib",
  "Narowal",
  "Shakargarh",
  "Zafarwal",
  "Pasrur",
  "Daska",
  "Sambrial",
  "Wazirabad",
  "Gujranwala Cantt",
  "Eminabad",
  "Qila Didar Singh",
  "Kamalia",
  "Pir Mahal",
  "Toba Tek Singh",
  "Rajana",
  "Faisalabad Cantt",
  "Summandri",
  "Tandlianwala",
  "Mamun Kanjan",
  "Chak Jhumra",
  "Rasul Nagar",
  "Nankana Sahib",
  "Shahpur",
  "Phalia",
  "Malakwal",
  "Kallar Kahar",
  "Talagang",
  "Pind Dadan Khan",
  "Ahmedpur East",
  "Yazman",
  "Khanpur",
  "Zahir Pir",
  "Liaquatpur",
  "Rahim Yar Khan Cantt",
  "Kashmir (Bhimber)",
];

const professionOptions = [
  "Doctor",
  "Surgeon",
  "Dentist",
  "Cardiologist",
  "Pediatrician",
  "Dermatologist",
  "Psychiatrist",
  "Psychologist",
  "Therapist",
  "Counselor",
  "Nurse",
  "Pharmacist",
  "Veterinarian",
  "Physiotherapist",
  "Nutritionist",
  "Dietitian",
  "Optometrist",
  "Radiologist",
  "Anesthesiologist",
  "Paramedic",
  "Medical Assistant",
  "Lab Technician",
  "Midwife",
  "Chiropractor",
  "Speech Therapist",
  "Occupational Therapist",
  "Homeopath",
  "Acupuncturist",
  "Software Engineer",
  "Civil Engineer",
  "Mechanical Engineer",
  "Electrical Engineer",
  "Electronics Engineer",
  "Chemical Engineer",
  "Aerospace Engineer",
  "Biomedical Engineer",
  "Environmental Engineer",
  "Industrial Engineer",
  "Architect",
  "Urban Planner",
  "Structural Engineer",
  "Petroleum Engineer",
  "Mining Engineer",
  "Nuclear Engineer",
  "Robotics Engineer",
  "Telecom Engineer",
  "Software Developer",
  "Web Developer",
  "Mobile App Developer",
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "DevOps Engineer",
  "Data Scientist",
  "Data Analyst",
  "Machine Learning Engineer",
  "AI Specialist",
  "Cybersecurity Analyst",
  "Network Administrator",
  "System Administrator",
  "Database Administrator",
  "Cloud Architect",
  "IT Manager",
  "IT Consultant",
  "QA Tester",
  "UX/UI Designer",
  "Game Developer",
  "Blockchain Developer",
  "IT Support Specialist",
  "Business Owner",
  "Entrepreneur",
  "CEO",
  "CFO",
  "CTO",
  "COO",
  "Project Manager",
  "Product Manager",
  "Operations Manager",
  "Business Analyst",
  "Management Consultant",
  "HR Manager",
  "Recruiter",
  "Training Manager",
  "Administrative Assistant",
  "Office Manager",
  "Executive Assistant",
  "Business Development Manager",
  "Sales Manager",
  "Marketing Manager",
  "Brand Manager",
  "Accountant",
  "Financial Analyst",
  "Investment Banker",
  "Stock Broker",
  "Financial Advisor",
  "Tax Consultant",
  "Auditor",
  "Bookkeeper",
  "Banker",
  "Loan Officer",
  "Insurance Agent",
  "Actuary",
  "Economist",
  "Statistician",
  "Teacher",
  "Professor",
  "Lecturer",
  "School Principal",
  "Vice Principal",
  "Education Consultant",
  "Curriculum Developer",
  "Librarian",
  "Teaching Assistant",
  "Tutor",
  "Early Childhood Educator",
  "Special Education Teacher",
  "University Dean",
  "Artist",
  "Musician",
  "Singer",
  "Actor",
  "Dancer",
  "Writer",
  "Author",
  "Poet",
  "Journalist",
  "Editor",
  "Content Writer",
  "Copywriter",
  "Graphic Designer",
  "Animator",
  "Video Editor",
  "Photographer",
  "Videographer",
  "Film Director",
  "Producer",
  "Music Composer",
  "Sound Engineer",
  "Voice Actor",
  "Influencer",
  "Content Creator",
  "Blogger",
  "YouTuber",
  "Podcaster",
  "Lawyer",
  "Advocate",
  "Legal Advisor",
  "Judge",
  "Paralegal",
  "Legal Assistant",
  "Notary Public",
  "Corporate Lawyer",
  "Criminal Lawyer",
  "Family Lawyer",
  "Human Rights Lawyer",
  "Intellectual Property Lawyer",
  "Sales Representative",
  "Sales Executive",
  "Account Executive",
  "Marketing Executive",
  "Social Media Manager",
  "Digital Marketing Specialist",
  "SEO Specialist",
  "Content Marketer",
  "Email Marketer",
  "PR Specialist",
  "Media Planner",
  "Market Research Analyst",
  "Advertising Manager",
  "Creative Director",
  "Customer Service Representative",
  "Call Center Agent",
  "Support Specialist",
  "Help Desk Technician",
  "Client Services Manager",
  "Customer Success Manager",
  "Technical Support Engineer",
  "Electrician",
  "Plumber",
  "Carpenter",
  "Mason",
  "Painter",
  "Welder",
  "Mechanic",
  "Auto Technician",
  "Tailor",
  "Chef",
  "Baker",
  "Butcher",
  "Farmer",
  "Gardener",
  "Landscaper",
  "Construction Worker",
  "Driver",
  "Pilot",
  "Hotel Manager",
  "Restaurant Manager",
  "Waiter",
  "Bartender",
  "Travel Agent",
  "Tour Guide",
  "Flight Attendant",
  "Event Planner",
  "Wedding Planner",
  "Caterer",
  "Housekeeper",
  "Civil Servant",
  "Government Officer",
  "Police Officer",
  "Firefighter",
  "Military Personnel",
  "Postal Worker",
  "Social Worker",
  "Public Health Official",
  "Diplomat",
  "Ambassador",
  "Politician",
  "City Planner",
  "Scientist",
  "Researcher",
  "Biologist",
  "Chemist",
  "Physicist",
  "Geologist",
  "Astronomer",
  "Environmental Scientist",
  "Forensic Scientist",
  "Marine Biologist",
  "Microbiologist",
  "Geneticist",
  "Neuroscientist",
  "Athlete",
  "Sports Coach",
  "Fitness Trainer",
  "Gym Instructor",
  "Yoga Teacher",
  "Personal Trainer",
  "Sports Therapist",
  "Referee",
  "Umpire",
  "Sports Commentator",
  "Professional Player",
  "News Anchor",
  "Reporter",
  "Radio Jockey",
  "TV Host",
  "Communications Specialist",
  "Media Analyst",
  "Brand Ambassador",
  "Real Estate Agent",
  "Property Manager",
  "Real Estate Broker",
  "Property Developer",
  "Real Estate Consultant",
  "Appraiser",
  "Real Estate Investor",
  "Logistics Manager",
  "Supply Chain Manager",
  "Procurement Officer",
  "Warehouse Manager",
  "Inventory Controller",
  "Fleet Manager",
  "Shipping Coordinator",
  "Customs Officer",
  "Delivery Driver",
  "Freelancer",
  "Consultant",
  "Homemaker",
  "Housewife",
  "Retired",
  "Student",
  "Unemployed",
  "Volunteer",
  "Self-Employed",
  "Small Business Owner",
  "Shopkeeper",
  "Vendor",
  "Merchant",
  "Trader",
  "Virtual Assistant",
  "Remote Worker",
  "Gig Worker",
  "Rideshare Driver",
  "Food Delivery Rider",
].sort();

const salaryOptions = [
  "0-25K",
  "26K-50K",
  "51K-75K",
  "76K-100K",
  "101K-150K",
  "151K-200K",
  "201K-300K",
  "301K-500K",
  "500K+",
];

const ICON_OPTIONS = [
  { name: "star-outline", color: "#FFB84D" },
  { name: "image-outline", color: "#8B4DFF" },
  { name: "camera-outline", color: "#00A0FF" },
  { name: "heart-outline", color: "#FF94B0" },
  { name: "tag-outline", color: "#33C37D" },
  { name: "alert-circle-outline", color: "#FF6B6B" },
];

// Interest and Hobbies Data
const INTEREST_DATA = [
  {
    id: "sports",
    name: "Sports",
    subCategories: [
      "Cricket",
      "Football/Soccer",
      "Basketball",
      "Tennis",
      "Running/Marathon",
      "Gym/Weight Training",
      "Yoga/Pilates",
      "Other Sports",
    ],
  },
  {
    id: "reading",
    name: "Reading",
    subCategories: [
      "Fiction",
      "Non-Fiction",
      "Biography",
      "Self-Help",
      "Poetry",
      "Magazines/News",
    ],
  },
  {
    id: "art",
    name: "Arts & Culture",
    subCategories: [
      "Painting/Drawing",
      "Sculpting",
      "Photography",
      "Graphic Design",
      "Crafting",
      "Music (Instrumental)",
      "Rapping",
      "Beatboxing",
      "Singing/Vocal",
      "Dancing/Choreography",
      "Acting/Theatre",
    ],
  },
  {
    id: "travel",
    name: "Travelling",
    subCategories: [
      "Adventure Travel",
      "Cultural Trips",
      "Road Trips",
      "Local Sightseeing",
      "Backpacking",
    ],
  },
  {
    id: "fitness",
    name: "Fitness",
    subCategories: [
      "Aerobics",
      "Cardio",
      "Weightlifting",
      "Hiking",
      "Martial Arts",
    ],
  },
  {
    id: "digital",
    name: "Digital",
    subCategories: [
      "Gaming",
      "Coding/Programming",
      "Social Media",
      "Content Creation",
      "Tech Gadgets",
    ],
  },
  {
    id: "gardening",
    name: "Gardening",
    subCategories: [
      "Indoor Plants",
      "Vegetable Gardening",
      "Landscape Design",
      "Bonsai",
    ],
  },
  {
    id: "food",
    name: "Food",
    subCategories: [
      "Cooking",
      "Baking",
      "Fine Dining",
      "Street Food",
      "Food Reviewing",
    ],
  },
  {
    id: "streaming",
    name: "Streaming & TV",
    subCategories: [
      "Netflix/HBO/Hulu",
      "YouTube (Long-form)",
      "TikTok/Reels (Short-form)",
      "Gaming Streams (Twitch)",
      "Sports Broadcasts",
      "Documentaries/News",
    ],
  },
  {
    id: "finance",
    name: "Finance & Investing",
    subCategories: [
      "Stock Market/Trading",
      "Personal Budgeting",
      "Cryptocurrency/NFTs",
      "Real Estate",
      "Entrepreneurship",
      "Side Hustles",
    ],
  },
  {
    id: "fashion",
    name: "Fashion & Style",
    subCategories: [
      "Streetwear",
      "Luxury & High-End Brands",
      "Sustainable Fashion",
      "Thrift/Vintage Shopping",
      "Style & Grooming Tips",
      "Cosmetics & Skincare",
    ],
  },
  {
    id: "automotive",
    name: "Automotive",
    subCategories: [
      "Cars/Bikes Reviews",
      "Car Modifications/DIY",
      "Racing & Motorsport",
      "Vintage & Classic Cars",
      "Electric Vehicles (EVs)",
      "Auto Repair/Maintenance",
    ],
  },
];

// ==================== MULTI-SELECT MODAL COMPONENT ====================
const MultiSelectModal = ({
  visible,
  onClose,
  options,
  selectedValues,
  onSelect,
  title,
  searchable = false,
}) => {
  const [tempSelected, setTempSelected] = useState(
    Array.isArray(selectedValues) ? selectedValues : [],
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredOptions, setFilteredOptions] = useState(options);

  useEffect(() => {
    if (visible) {
      setTempSelected(Array.isArray(selectedValues) ? selectedValues : []);
      setSearchQuery("");
      setFilteredOptions(options);
    }
  }, [visible, selectedValues, options]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredOptions(options);
    } else {
      const filtered = options.filter((option) =>
        option.toLowerCase().includes(searchQuery.toLowerCase()),
      );
      setFilteredOptions(filtered);
    }
  }, [searchQuery, options]);

  const toggleOption = (option) => {
    setTempSelected((prev) => {
      const currentArray = Array.isArray(prev) ? prev : [];
      if (currentArray.includes(option)) {
        return currentArray.filter((item) => item !== option);
      } else {
        return [...currentArray, option];
      }
    });
  };

  const handleDone = () => {
    onSelect(tempSelected);
    onClose();
  };

  const handleClear = () => {
    setTempSelected([]);
  };

  const selectAll = () => {
    setTempSelected([...options]);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
            <MaterialIcons name="arrow-back" size={28} color="#333" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>{title}</Text>
          <TouchableOpacity onPress={handleClear} style={styles.clearButton}>
            <Text style={styles.clearButtonText}>Clear</Text>
          </TouchableOpacity>
        </View>

        {searchable && (
          <View style={styles.searchContainer}>
            <MaterialIcons
              name="search"
              size={20}
              color="#999"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Search..."
              placeholderTextColor="#999"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                style={styles.clearSearchButton}
              >
                <MaterialIcons name="close" size={18} color="#999" />
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={styles.selectAllContainer}>
          <TouchableOpacity onPress={selectAll} style={styles.selectAllButton}>
            <Text style={styles.selectAllText}>Select All</Text>
          </TouchableOpacity>
          <View style={styles.selectedCountBadge}>
            <Text style={styles.selectedCountText}>{tempSelected.length}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent}>
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, index) => {
              const isSelected =
                Array.isArray(tempSelected) && tempSelected.includes(option);
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.modalOptionItem,
                    isSelected && styles.modalOptionItemSelected,
                  ]}
                  onPress={() => toggleOption(option)}
                >
                  <View style={styles.checkboxContainer}>
                    {isSelected ? (
                      <MaterialIcons
                        name="check-box"
                        size={24}
                        color="#FF7800"
                      />
                    ) : (
                      <View style={styles.uncheckedBox} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.modalOptionText,
                      isSelected && styles.modalOptionTextSelected,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.noResultsContainer}>
              <MaterialIcons name="search-off" size={48} color="#ccc" />
              <Text style={styles.noResultsText}>No matches found</Text>
            </View>
          )}
        </ScrollView>

        <TouchableOpacity onPress={handleDone} style={styles.modalDoneButton}>
          <LinearGradient
            colors={["#FF7E1D", "#FFD464"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.saveButtonGradient}
          >
            <Text style={styles.saveButtonText}>Done</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

// ==================== MAJOR SUB-MODAL COMPONENT ====================
const MajorSubModal = ({ visible, onClose, onSelectMajor, selectedEducation }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredMajors, setFilteredMajors] = useState(MAJORS_LIST);

  useEffect(() => {
    if (visible) {
      setSearchQuery("");
      setFilteredMajors(MAJORS_LIST);
    }
  }, [visible]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredMajors(MAJORS_LIST);
    } else {
      const filtered = MAJORS_LIST.filter(major =>
        major.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredMajors(filtered);
    }
  }, [searchQuery]);

  const handleMajorSelect = (major) => {
    const combinedEducation = `${selectedEducation} - ${major}`;
    onSelectMajor(combinedEducation);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
            <MaterialIcons name="arrow-back" size={28} color="#333" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Select Major</Text>
          <View style={{ width: 28 }} />
        </View>

        <View style={styles.searchContainer}>
          <MaterialIcons name="search" size={20} color="#999" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search major..."
            placeholderTextColor="#999"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")} style={styles.clearSearchButton}>
              <MaterialIcons name="close" size={18} color="#999" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.modalContent}>
          {filteredMajors.length > 0 ? (
            filteredMajors.map((major, index) => (
              <TouchableOpacity
                key={index}
                style={styles.modalOptionItem}
                onPress={() => handleMajorSelect(major)}
              >
                <MaterialIcons name="school" size={20} color="#FF7800" style={{ marginRight: 12 }} />
                <Text style={styles.modalOptionText}>{major}</Text>
                <MaterialIcons name="chevron-right" size={20} color="#ccc" />
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.noResultsContainer}>
              <MaterialIcons name="search-off" size={48} color="#ccc" />
              <Text style={styles.noResultsText}>No majors found</Text>
            </View>
          )}
        </ScrollView>

        <TouchableOpacity onPress={onClose} style={styles.modalDoneButton}>
          <LinearGradient
            colors={["#FF7E1D", "#FFD464"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.saveButtonGradient}
          >
            <Text style={styles.saveButtonText}>Cancel</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

// ==================== MAIN COMPONENT ====================
const CreateNewSurveyScreen = ({ navigation, route }) => {
  const [isPublicForm, setIsPublicForm] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  const [formHeading, setFormHeading] = useState("");
  const [formDescription, setFormDescription] = useState("");

  const [estimatedTime, setEstimatedTime] = useState(300);
  const [minTimeThreshold, setMinTimeThreshold] = useState(60);
  const [maxTimeThreshold, setMaxTimeThreshold] = useState(540);

  const [selectedGenders, setSelectedGenders] = useState([]);
  const [showGenderModal, setShowGenderModal] = useState(false);

  const [selectedAges, setSelectedAges] = useState([]);
  const [showAgeModal, setShowAgeModal] = useState(false);

  const [selectedMaritalStatuses, setSelectedMaritalStatuses] = useState([]);
  const [showMaritalStatusModal, setShowMaritalStatusModal] = useState(false);

  const [selectedLocations, setSelectedLocations] = useState([]);
  const [showLocationModal, setShowLocationModal] = useState(false);

  const [selectedEducations, setSelectedEducations] = useState([]);
  const [showEducationModal, setShowEducationModal] = useState(false);

  const [selectedProfessions, setSelectedProfessions] = useState([]);
  const [showProfessionModal, setShowProfessionModal] = useState(false);

  const [selectedSalaries, setSelectedSalaries] = useState([]);
  const [showSalaryModal, setShowSalaryModal] = useState(false);

  const [selectedInterests, setSelectedInterests] = useState([]);

  const [showInterestsDropdown, setShowInterestsDropdown] = useState(false);
  const [showSubCategoryModal, setShowSubCategoryModal] = useState(false);
  const [selectedMainCategory, setSelectedMainCategory] = useState(null);

  // Major modal states
  const [showMajorModal, setShowMajorModal] = useState(false);
  const [pendingEducation, setPendingEducation] = useState(null);

  const [questions, setQuestions] = useState([
    {
      id: 1,
      questionText: "",
      questionType: "multiple_choice",
      options: ["", "", ""],
      isRequired: true,
      media: null,
    },
  ]);

  const [showQuestionTypeModal, setShowQuestionTypeModal] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  const [showImageIconActionModal, setShowImageIconActionModal] =
    useState(false);
  const [showIconPickerModal, setShowIconPickerModal] = useState(false);

  const [validationErrors, setValidationErrors] = useState({
    formHeading: false,
    formDescription: false,
    category: false,
    questions: {},
  });

  const [isSaving, setIsSaving] = useState(false);
  const [draftId, setDraftId] = useState(null);

  const [duplicateQuestionIds, setDuplicateQuestionIds] = useState([]);
  const [attentionCheckInfo, setAttentionCheckInfo] = useState(null);

  // ==================== HELPER FUNCTION TO EXTRACT FILTER VALUES ====================
  const extractFilterValues = (filterData) => {
    if (!filterData) return [];
    if (Array.isArray(filterData)) return filterData;
    if (typeof filterData === "object") {
      return Object.values(filterData);
    }
    return [];
  };

  // ==================== EDUCATION HANDLERS ====================
  const handleEducationSelect = (education) => {
    const requiresMajor = education === "Bachelors" || education === "Masters" || education === "PhD";
    
    if (requiresMajor) {
      setPendingEducation(education);
      setShowMajorModal(true);
    } else {
      setSelectedEducations(prev => {
        const currentArray = Array.isArray(prev) ? prev : [];
        if (currentArray.includes(education)) {
          return currentArray.filter(e => e !== education);
        }
        return [...currentArray, education];
      });
    }
  };

  const handleMajorSelected = (combinedEducation) => {
    setSelectedEducations(prev => {
      const currentArray = Array.isArray(prev) ? prev : [];
      if (currentArray.includes(combinedEducation)) {
        return currentArray.filter(e => e !== combinedEducation);
      }
      return [...currentArray, combinedEducation];
    });
    setPendingEducation(null);
  };

  // ==================== EFFECTS ====================
  useEffect(() => {
    const newMinTime = Math.max(60, estimatedTime - 240);
    const newMaxTime = estimatedTime + 240;
    setMinTimeThreshold(newMinTime);
    setMaxTimeThreshold(newMaxTime);
  }, [estimatedTime]);

  useEffect(() => {
    const loadDraftData = async () => {
      const draftData = route.params?.draftData;

      if (draftData) {
        console.log("🔍 Loading draft data for editing");
        console.log(
          "🔍 Demographic filters from DB:",
          draftData.demographicFilters,
        );

        setFormHeading(draftData.formHeading || "");
        setFormDescription(draftData.formDescription || "");
        setSelectedCategory(draftData.selectedCategory || null);
        setIsPublicForm(draftData.isPublicForm || false);

        setEstimatedTime(draftData.estimated_completion_time || 300);
        setMinTimeThreshold(
          draftData.min_time_threshold ||
            Math.max(60, (draftData.estimated_completion_time || 300) - 240),
        );
        setMaxTimeThreshold(
          draftData.max_time_threshold ||
            (draftData.estimated_completion_time || 300) + 240,
        );

        if (draftData.id) {
          setDraftId(draftData.id.toString());
        }

        if (draftData.duplicate_question_ids) {
          setDuplicateQuestionIds(draftData.duplicate_question_ids);
        }

        if (draftData.attention_check_info) {
          setAttentionCheckInfo(draftData.attention_check_info);
        }

        const rawQuestions = standardizeQuestionFormat(
          draftData.questions || [],
        );
        console.log("📊 Raw questions from draft:", rawQuestions.length);

        const transformedQuestions = rawQuestions.map((question, index) => {
          let optionsArray = preserveOptionsArray(question.options);

          if (
            ["multiple_choice", "checkboxes", "dropdown"].includes(
              question.questionType,
            )
          ) {
            if (optionsArray.length === 0) {
              optionsArray = ["", "", ""];
            } else {
              optionsArray = [...optionsArray];
            }
          }

          const transformed = {
            id: question.id || index + 1,
            questionText: question.questionText || "",
            questionType: question.questionType || "multiple_choice",
            options: optionsArray,
            isRequired:
              question.isRequired !== undefined ? question.isRequired : true,
            media: question.media || null,
            isDuplicate: question.isDuplicate || false,
            isAttentionCheck: question.isAttentionCheck || false,
            originalQuestionId: question.originalQuestionId || null,
            originalQuestionText: question.originalQuestionText || null,
          };

          return transformed;
        });

        if (transformedQuestions.length === 0) {
          transformedQuestions.push({
            id: 1,
            questionText: "",
            questionType: "multiple_choice",
            options: ["", "", ""],
            isRequired: true,
            media: null,
          });
        }

        setQuestions(transformedQuestions);

        if (draftData.demographicFilters) {
          const filters = draftData.demographicFilters;

          setSelectedGenders(extractFilterValues(filters.genders));
          setSelectedAges(extractFilterValues(filters.ages));
          setSelectedMaritalStatuses(
            extractFilterValues(filters.marital_statuses),
          );
          setSelectedLocations(extractFilterValues(filters.locations));
          setSelectedEducations(extractFilterValues(filters.educations));
          setSelectedProfessions(extractFilterValues(filters.professions));
          setSelectedSalaries(extractFilterValues(filters.salaries));

          if (filters.interests) {
            if (Array.isArray(filters.interests)) {
              setSelectedInterests(filters.interests);
            } else if (typeof filters.interests === "object") {
              setSelectedInterests(Object.values(filters.interests));
            } else {
              setSelectedInterests([]);
            }
          }
        }
      }
    };

    loadDraftData();
  }, [route.params]);

  useEffect(() => {
    (async () => {
      try {
        const { status } =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          console.log("Media library permission not granted");
        }
      } catch (e) {}
    })();
  }, []);

  // ==================== HANDLERS ====================
  const handlePublicFormToggle = (value) => {
    if (value) {
      Alert.alert(
        "Switch to Public Form",
        "Public forms are visible to ALL users. All demographic filters will be removed.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Continue",
            onPress: () => {
              setIsPublicForm(true);
              setSelectedGenders([]);
              setSelectedAges([]);
              setSelectedMaritalStatuses([]);
              setSelectedLocations([]);
              setSelectedEducations([]);
              setSelectedProfessions([]);
              setSelectedSalaries([]);
              setSelectedInterests([]);
            },
          },
        ],
      );
    } else {
      setIsPublicForm(false);
    }
  };

  const handleCategorySelect = (category) => {
    setSelectedCategory(category);
    setShowCategoryDropdown(false);
    if (validationErrors.category) {
      setValidationErrors((prev) => ({ ...prev, category: false }));
    }
  };

  const closeAllDropdowns = () => {
    setShowCategoryDropdown(false);
  };

  // ==================== VALIDATION ====================
  const validateFormForPreview = () => {
    const errors = {
      formHeading: !formHeading.trim(),
      formDescription: !formDescription.trim(),
      category: !selectedCategory,
      questions: {},
    };

    questions.forEach((question, index) => {
      const questionErrors = {};

      if (!question.questionText.trim()) {
        questionErrors.text = true;
      }

      if (
        ["multiple_choice", "checkboxes", "dropdown"].includes(
          question.questionType,
        )
      ) {
        const emptyOptions = question.options.some(
          (option) => !option || option.trim() === "",
        );
        if (emptyOptions) {
          questionErrors.options = true;
        }
      }

      if (Object.keys(questionErrors).length > 0) {
        errors.questions[index] = questionErrors;
      }
    });

    setValidationErrors(errors);
    return (
      !errors.formHeading &&
      !errors.formDescription &&
      !errors.category &&
      Object.keys(errors.questions).length === 0
    );
  };

  // ==================== QUESTION HANDLERS ====================
  const updateQuestionText = (text) => {
    const updatedQuestions = [...questions];
    updatedQuestions[currentQuestionIndex] = {
      ...updatedQuestions[currentQuestionIndex],
      questionText: text,
    };
    setQuestions(updatedQuestions);

    if (validationErrors.questions[currentQuestionIndex]?.text && text.trim()) {
      setValidationErrors((prev) => ({
        ...prev,
        questions: {
          ...prev.questions,
          [currentQuestionIndex]: {
            ...prev.questions[currentQuestionIndex],
            text: false,
          },
        },
      }));
    }
  };

  const updateOptionText = (optionIndex, text) => {
    const updatedQuestions = [...questions];
    const updatedOptions = [...updatedQuestions[currentQuestionIndex].options];
    updatedOptions[optionIndex] = text;
    updatedQuestions[currentQuestionIndex] = {
      ...updatedQuestions[currentQuestionIndex],
      options: updatedOptions,
    };
    setQuestions(updatedQuestions);

    const currentQuestion = updatedQuestions[currentQuestionIndex];
    const hasEmptyOptions = currentQuestion.options.some(
      (option) => !option || option.trim() === "",
    );

    if (
      validationErrors.questions[currentQuestionIndex]?.options &&
      !hasEmptyOptions
    ) {
      setValidationErrors((prev) => ({
        ...prev,
        questions: {
          ...prev.questions,
          [currentQuestionIndex]: {
            ...prev.questions[currentQuestionIndex],
            options: false,
          },
        },
      }));
    }
  };

  const addNewOption = () => {
    const updatedQuestions = [...questions];
    const updatedOptions = [...updatedQuestions[currentQuestionIndex].options];
    updatedOptions.push("");
    updatedQuestions[currentQuestionIndex] = {
      ...updatedQuestions[currentQuestionIndex],
      options: updatedOptions,
    };
    setQuestions(updatedQuestions);
  };

  const removeOption = (optionIndex) => {
    const updatedQuestions = [...questions];
    const updatedOptions = [...updatedQuestions[currentQuestionIndex].options];
    if (updatedOptions.length > 1) {
      updatedOptions.splice(optionIndex, 1);
      updatedQuestions[currentQuestionIndex] = {
        ...updatedQuestions[currentQuestionIndex],
        options: updatedOptions,
      };
      setQuestions(updatedQuestions);
    }
  };

  const addNewQuestion = () => {
    const newQuestion = {
      id: questions.length + 1,
      questionText: "",
      questionType: "multiple_choice",
      options: ["", "", ""],
      isRequired: true,
      media: null,
      isDuplicate: false,
      isAttentionCheck: false,
    };
    setQuestions([...questions, newQuestion]);
    setCurrentQuestionIndex(questions.length);
  };

  const toggleQuestionRequired = () => {
    const updatedQuestions = [...questions];
    updatedQuestions[currentQuestionIndex] = {
      ...updatedQuestions[currentQuestionIndex],
      isRequired: !updatedQuestions[currentQuestionIndex].isRequired,
    };
    setQuestions(updatedQuestions);
  };

  const removeQuestion = (indexToRemove) => {
    if (questions.length === 1) {
      const resetQuestion = {
        id: 1,
        questionText: "",
        questionType: "multiple_choice",
        options: ["", "", ""],
        isRequired: true,
        media: null,
        isDuplicate: false,
        isAttentionCheck: false,
      };
      setQuestions([resetQuestion]);
      setCurrentQuestionIndex(0);

      setValidationErrors((prev) => ({
        ...prev,
        questions: {},
      }));
      return;
    }

    const updated = questions.filter((_, idx) => idx !== indexToRemove);
    const reId = updated.map((q, idx) => ({ ...q, id: idx + 1 }));
    setQuestions(reId);

    const newValidationErrors = { ...validationErrors.questions };
    delete newValidationErrors[indexToRemove];

    const reindexedErrors = {};
    Object.keys(newValidationErrors).forEach((key) => {
      const oldIndex = parseInt(key);
      if (oldIndex > indexToRemove) {
        reindexedErrors[oldIndex - 1] = newValidationErrors[key];
      } else if (oldIndex < indexToRemove) {
        reindexedErrors[oldIndex] = newValidationErrors[key];
      }
    });

    setValidationErrors((prev) => ({
      ...prev,
      questions: reindexedErrors,
    }));

    if (indexToRemove === currentQuestionIndex) {
      const newIndex = Math.max(0, currentQuestionIndex - 1);
      setCurrentQuestionIndex(newIndex);
    } else if (indexToRemove < currentQuestionIndex) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    } else {
      setCurrentQuestionIndex(currentQuestionIndex);
    }
  };

  // ==================== INTEREST HANDLERS ====================
  const handleMainCategorySelect = (category) => {
    if (isPublicForm) return;
    setSelectedMainCategory(category);
    setShowInterestsDropdown(false);
    setShowSubCategoryModal(true);
  };

  const handleSubCategorySelect = (subCategory) => {
    const interestString = `${selectedMainCategory.name} - ${subCategory}`;

    setSelectedInterests((prev) => {
      if (prev.includes(interestString)) {
        return prev.filter((item) => item !== interestString);
      }
      return [...prev, interestString];
    });
  };

  const isSubCategorySelected = (subCategory) => {
    const interestString = `${selectedMainCategory.name} - ${subCategory}`;
    return selectedInterests.includes(interestString);
  };

  const removeInterest = (interest) => {
    if (isPublicForm) return;
    setSelectedInterests((prev) => prev.filter((item) => item !== interest));
  };

  const getSelectedInterestsDisplay = () => {
    if (selectedInterests.length === 0) return "Select Interests";
    if (selectedInterests.length === 1) return selectedInterests[0];
    return `${selectedInterests.length} interests selected`;
  };

  const getSelectedDisplay = (selectedArray, defaultText = "Any") => {
    const safeArray = Array.isArray(selectedArray) ? selectedArray : [];
    if (safeArray.length === 0) return defaultText;
    if (safeArray.length === 1) return safeArray[0];
    return `${safeArray.length} selected`;
  };

  const renderSelectedChips = (selectedArray, onRemove, color = "#FF7800") => {
    const safeArray = Array.isArray(selectedArray) ? selectedArray : [];
    if (safeArray.length === 0) return null;

    return (
      <View style={styles.selectedChipsContainer}>
        {safeArray.map((item, index) => {
          const displayText =
            typeof item === "string" ? item : String(item || "");
          return (
            <View
              key={index}
              style={[
                styles.chip,
                { backgroundColor: color + "20", borderColor: color },
              ]}
            >
              <Text
                style={[styles.chipText, { color }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {displayText}
              </Text>
              <TouchableOpacity
                onPress={() => onRemove(item)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons name="close" size={16} color={color} />
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    );
  };

  // ==================== MEDIA HANDLERS ====================
  const openImageIconAction = () => {
    setShowImageIconActionModal(true);
  };

  const pickImageFromLibrary = async () => {
    try {
      setShowImageIconActionModal(false);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled) {
        const updated = [...questions];
        updated[currentQuestionIndex] = {
          ...updated[currentQuestionIndex],
          media: {
            type: "image",
            uri: result.assets[0].uri,
          },
        };
        setQuestions(updated);
      }
    } catch (e) {
      Alert.alert("Error", "Could not open image library.");
    }
  };

  const openIconPicker = () => {
    setShowImageIconActionModal(false);
    setShowIconPickerModal(true);
  };

  const setIconForCurrentQuestion = (iconName, iconColor) => {
    const updated = [...questions];
    updated[currentQuestionIndex] = {
      ...updated[currentQuestionIndex],
      media: {
        type: "icon",
        iconName,
        iconColor,
      },
    };
    setQuestions(updated);
    setShowIconPickerModal(false);
  };

  const removeMediaFromCurrentQuestion = () => {
    const updated = [...questions];
    updated[currentQuestionIndex] = {
      ...updated[currentQuestionIndex],
      media: null,
    };
    setQuestions(updated);
    setShowImageIconActionModal(false);
    setShowIconPickerModal(false);
  };

  // ==================== DATABASE OPERATIONS ====================
  const saveDraftToSupabase = async (questionsToSave = questions) => {
    try {
      console.log("=== SAVE DRAFT STARTED ===");

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("User not authenticated. Please sign in again.");
      }

      const userId = user.id;

      const minTime = Math.max(60, estimatedTime - 240);
      const maxTime = estimatedTime + 240;

      let demographicFilters = {};

      if (!isPublicForm) {
        demographicFilters = {
          genders: selectedGenders.length > 0 ? selectedGenders : null,
          ages: selectedAges.length > 0 ? selectedAges : null,
          marital_statuses:
            selectedMaritalStatuses.length > 0 ? selectedMaritalStatuses : null,
          locations: selectedLocations.length > 0 ? selectedLocations : null,
          educations: selectedEducations.length > 0 ? selectedEducations : null,
          professions:
            selectedProfessions.length > 0 ? selectedProfessions : null,
          salaries: selectedSalaries.length > 0 ? selectedSalaries : null,
          interests: selectedInterests.length > 0 ? selectedInterests : null,
        };

        Object.keys(demographicFilters).forEach((key) => {
          if (demographicFilters[key] === null) {
            delete demographicFilters[key];
          }
        });
      }

      console.log("🟢 Saving demographic filters:", demographicFilters);

      let finalQuestions = [...questionsToSave];
      let finalDuplicateQuestionIds = [...duplicateQuestionIds];
      let finalAttentionCheckInfo = attentionCheckInfo;

      finalQuestions = finalQuestions.filter(
        (q) => !q.isDuplicate && !q.isAttentionCheck,
      );
      finalDuplicateQuestionIds = [];
      finalAttentionCheckInfo = null;

      console.log("🎯 Adding attention check (automatically)...");
      const result = addAttentionCheckQuestion(finalQuestions);
      finalQuestions = result.questions;
      finalAttentionCheckInfo = result.attentionCheckInfo;

      const preparedQuestions = finalQuestions.map((q) => {
        const cleanQuestion = removeUndefinedValues(q);

        let optionsArray = preserveOptionsArray(cleanQuestion.options);

        if (
          ["multiple_choice", "checkboxes", "dropdown"].includes(
            cleanQuestion.questionType,
          )
        ) {
          if (optionsArray.length < 2) {
            const needed = 2 - optionsArray.length;
            for (let i = 0; i < needed; i++) {
              optionsArray.push("");
            }
          }
        }

        return {
          ...cleanQuestion,
          options: optionsArray,
          id: String(cleanQuestion.id || Date.now()),
        };
      });

      const surveyData = removeUndefinedValues({
        title: formHeading.trim() || "Untitled Survey",
        description: formDescription.trim() || "No description",
        category: selectedCategory,
        is_public_form: isPublicForm,
        plan: "basic",
        plan_name: "Basic Plan",
        questions: preparedQuestions,
        demographic_filters: isPublicForm
          ? null
          : Object.keys(demographicFilters).length > 0
            ? demographicFilters
            : null,
        is_draft: true,
        status: "draft",
        responses_collected: 0,
        total_responses: 100,
        price: 300,
        user_id: userId,
        estimated_completion_time: estimatedTime,
        min_time_threshold: minTime,
        max_time_threshold: maxTime,
        attention_check_enabled: true,
        attention_check_info: finalAttentionCheckInfo,
        quality_validation_enabled: true,
        duplicate_questions_enabled: false,
        duplicate_question_ids: "[]",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (!surveyData.title || !surveyData.category) {
        throw new Error("Title and category are required for draft");
      }

      const { data, error } = await supabase
        .from("surveys")
        .insert([surveyData])
        .select();

      if (error) {
        console.error("Supabase Insert Error:", error);
        throw new Error(error.message || "Failed to save draft");
      }

      console.log("✅ Draft saved successfully!");

      const savedId = data?.[0]?.id;
      if (!savedId) {
        throw new Error("No ID returned from database");
      }

      setQuestions(finalQuestions);
      setDuplicateQuestionIds(finalDuplicateQuestionIds);
      setAttentionCheckInfo(finalAttentionCheckInfo);

      return savedId.toString();
    } catch (error) {
      console.error("❌ Error saving draft to Supabase:", error);
      throw error;
    }
  };

  const updateDraftInSupabase = async (questionsToSave = questions) => {
    try {
      console.log("=== UPDATE DRAFT STARTED ===");

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("User not authenticated. Please sign in again.");
      }

      const userId = user.id;

      const minTime = Math.max(60, estimatedTime - 240);
      const maxTime = estimatedTime + 240;

      let demographicFilters = {};

      if (!isPublicForm) {
        demographicFilters = {
          genders: selectedGenders.length > 0 ? selectedGenders : null,
          ages: selectedAges.length > 0 ? selectedAges : null,
          marital_statuses:
            selectedMaritalStatuses.length > 0 ? selectedMaritalStatuses : null,
          locations: selectedLocations.length > 0 ? selectedLocations : null,
          educations: selectedEducations.length > 0 ? selectedEducations : null,
          professions:
            selectedProfessions.length > 0 ? selectedProfessions : null,
          salaries: selectedSalaries.length > 0 ? selectedSalaries : null,
          interests: selectedInterests.length > 0 ? selectedInterests : null,
        };

        Object.keys(demographicFilters).forEach((key) => {
          if (demographicFilters[key] === null) {
            delete demographicFilters[key];
          }
        });
      }

      console.log("🟢 Updating demographic filters:", demographicFilters);

      let finalQuestions = [...questionsToSave];
      let finalDuplicateQuestionIds = [...duplicateQuestionIds];
      let finalAttentionCheckInfo = attentionCheckInfo;

      finalQuestions = finalQuestions.filter(
        (q) => !q.isDuplicate && !q.isAttentionCheck,
      );
      finalDuplicateQuestionIds = [];
      finalAttentionCheckInfo = null;

      console.log("🎯 Adding attention check (automatically)...");
      const result = addAttentionCheckQuestion(finalQuestions);
      finalQuestions = result.questions;
      finalAttentionCheckInfo = result.attentionCheckInfo;

      const preparedQuestions = finalQuestions.map((q) => {
        const cleanQuestion = removeUndefinedValues(q);

        let optionsArray = preserveOptionsArray(cleanQuestion.options);

        if (
          ["multiple_choice", "checkboxes", "dropdown"].includes(
            cleanQuestion.questionType,
          )
        ) {
          if (optionsArray.length < 2) {
            const needed = 2 - optionsArray.length;
            for (let i = 0; i < needed; i++) {
              optionsArray.push("");
            }
          }
        }

        return {
          ...cleanQuestion,
          options: optionsArray,
          id: String(cleanQuestion.id || Date.now()),
        };
      });

      const updateData = removeUndefinedValues({
        title: formHeading.trim() || "Untitled Survey",
        description: formDescription.trim() || "No description",
        category: selectedCategory,
        is_public_form: isPublicForm,
        plan: "basic",
        plan_name: "Basic Plan",
        questions: preparedQuestions,
        demographic_filters: isPublicForm
          ? null
          : Object.keys(demographicFilters).length > 0
            ? demographicFilters
            : null,
        estimated_completion_time: estimatedTime,
        min_time_threshold: minTime,
        max_time_threshold: maxTime,
        attention_check_enabled: true,
        attention_check_info: finalAttentionCheckInfo,
        quality_validation_enabled: true,
        duplicate_questions_enabled: false,
        duplicate_question_ids: "[]",
        updated_at: new Date().toISOString(),
      });

      console.log("Updating draft ID:", draftId);

      const { data, error } = await supabase
        .from("surveys")
        .update(updateData)
        .eq("id", draftId)
        .select();

      if (error) {
        console.error("Supabase Update Error:", error);
        throw new Error(error.message || "Failed to update draft");
      }

      console.log("✅ Draft updated successfully!");

      setQuestions(finalQuestions);
      setDuplicateQuestionIds(finalDuplicateQuestionIds);
      setAttentionCheckInfo(finalAttentionCheckInfo);

      return draftId;
    } catch (error) {
      console.error("❌ Error updating draft in Supabase:", error);
      throw error;
    }
  };

  // ==================== FIXED: ACTIONS WITH VALIDATION ====================
  const handleSaveDraft = async () => {
    try {
      if (isSaving) return;

      if (!validateAtLeastOneRequired(questions)) {
        Alert.alert(
          "Required Question Missing",
          "There should be atleast one required question in the survey.\n\n",
          [{ text: "OK" }],
        );
        setIsSaving(false);
        return;
      }

      setIsSaving(true);
      console.log("=== SAVE DRAFT ACTION ===");

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert(
          "Authentication Required",
          "You need to be signed in to save drafts.",
          [{ text: "OK", onPress: () => navigation.navigate("SignIn") }],
        );
        setIsSaving(false);
        return;
      }

      let savedDraftId;

      if (draftId) {
        console.log("Updating existing draft...");
        savedDraftId = await updateDraftInSupabase();
      } else {
        console.log("Creating new draft...");
        if (!formHeading.trim() || !selectedCategory) {
          Alert.alert(
            "Incomplete Form",
            "Please fill at least:\n• Form Heading\n• Category\n\nYou can save as draft, but these are required to publish.",
            [
              {
                text: "Cancel",
                style: "cancel",
                onPress: () => setIsSaving(false),
              },
              {
                text: "Save Anyway",
                onPress: async () => {
                  try {
                    console.log("Saving draft without required fields...");
                    const newDraftId = await saveDraftToSupabase();
                    console.log("Draft saved with ID:", newDraftId);
                    setDraftId(newDraftId);
                    Alert.alert("Draft Saved", "Draft saved successfully!", [
                      {
                        text: "OK",
                        onPress: () => navigation.navigate("CreatorDashboard"),
                      },
                    ]);
                  } catch (error) {
                    console.error("Save error details:", error);
                    Alert.alert("Error", `Failed to save: ${error.message}`);
                  } finally {
                    setIsSaving(false);
                  }
                },
              },
            ],
          );
          return;
        } else {
          savedDraftId = await saveDraftToSupabase();
          setDraftId(savedDraftId);
        }
      }

      console.log("Draft saved/updated with ID:", savedDraftId);
      Alert.alert(
        "Draft Saved",
        draftId ? "Draft updated successfully!" : "Draft saved successfully!",
        [
          {
            text: "OK",
            onPress: () => navigation.navigate("CreatorDashboard"),
          },
        ],
      );
    } catch (error) {
      console.error("=== SAVE DRAFT ERROR ===");
      console.error("Error message:", error.message);
      console.error("Full error:", error);
      Alert.alert("Error", `Failed to save draft: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreview = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      Alert.alert(
        "Authentication Required",
        "You need to be signed in to save and preview surveys.",
        [{ text: "OK", onPress: () => navigation.navigate("SignIn") }],
      );
      return;
    }

    if (!validateAtLeastOneRequired(questions)) {
      Alert.alert(
        "Required Question Missing",
        "Survey mein kam se kam 1 question REQUIRED hona chahiye.\n\nKisi bhi question ke 'Required' toggle ON karein.",
        [{ text: "OK" }],
      );
      return;
    }

    if (!validateFormForPreview()) {
      Alert.alert(
        "Validation Error",
        "Please fix the following issues:\n\n" +
          (validationErrors.formHeading
            ? "• Form heading cannot be empty\n"
            : "") +
          (validationErrors.formDescription
            ? "• Form description cannot be empty\n"
            : "") +
          (validationErrors.category ? "• Category must be selected\n" : "") +
          (Object.keys(validationErrors.questions).length > 0
            ? "• Some questions have empty fields or options\n"
            : ""),
        [{ text: "OK" }],
      );
      return;
    }

    try {
      let finalQuestions = [...questions];
      let finalAttentionInfo = attentionCheckInfo;

      console.log("🎯 Adding attention check for preview...");
      const result = addAttentionCheckQuestion(finalQuestions);
      finalQuestions = result.questions;
      finalAttentionInfo = result.attentionCheckInfo;

      let previewDraftId = draftId;

      if (!draftId) {
        console.log("No existing draft, creating new one for preview...");
        previewDraftId = await saveDraftToSupabase(finalQuestions);
        setDraftId(previewDraftId);
      } else {
        console.log("Updating existing draft for preview...");
        previewDraftId = await updateDraftInSupabase(finalQuestions);
      }

      if (!previewDraftId) {
        throw new Error("Draft saved/updated but no ID returned");
      }

      const safeDraftId = previewDraftId.toString();

      const formData = {
        id: safeDraftId,
        formHeading: formHeading.trim() || "Untitled Survey",
        formDescription: formDescription.trim() || "No description",
        selectedCategory,
        isPublicForm,
        questions: finalQuestions,
        demographicFilters: {
          genders: selectedGenders,
          ages: selectedAges,
          maritalStatuses: selectedMaritalStatuses,
          locations: selectedLocations,
          educations: selectedEducations,
          professions: selectedProfessions,
          salaries: selectedSalaries,
          interests: selectedInterests,
        },
        estimated_completion_time: estimatedTime,
        min_time_threshold: Math.max(60, estimatedTime - 240),
        max_time_threshold: estimatedTime + 240,
        isFromDraft: true,
        user_id: user.id,
      };

      console.log("Navigating to Preview with draft ID:", safeDraftId);

      navigation.navigate("PreviewScreen", {
        formData,
        draftId: safeDraftId,
      });
    } catch (error) {
      console.error("Error saving draft for preview:", error);
      Alert.alert(
        "Save Failed",
        `Could not save draft: ${error.message}\n\nPlease try saving manually first.`,
      );
    }
  };

  const getDraftDisplayText = () => {
    if (!draftId) return "";

    try {
      const draftIdStr = String(draftId);
      if (draftIdStr.length > 8) {
        return `${draftIdStr.substring(0, 8)}...`;
      }
      return draftIdStr;
    } catch (error) {
      console.error("Error formatting draft ID:", error);
      return draftId;
    }
  };

  // ==================== RENDER HELPERS ====================
  const renderDropdown = (
    options,
    selectedValue,
    showDropdown,
    setShowDropdown,
    onSelect,
    placeholder,
    disabled = false,
    hasError = false,
) => (
    <View style={styles.dropdownContainer}>
        <TouchableOpacity
            style={[
                styles.dropdownInput,
                disabled && styles.disabledDropdown,
                hasError && styles.errorInput,
            ]}
            onPress={() => {
                if (disabled) return;
                closeAllDropdowns();
                setShowDropdown(!showDropdown);
            }}
            disabled={disabled}
            activeOpacity={0.7}
        >
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                <Text
                    style={[
                        selectedValue
                            ? styles.dropdownSelected
                            : styles.dropdownPlaceholder,
                        disabled && styles.disabledText,
                        { flex: 1 }
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                >
                    {selectedValue || placeholder}
                </Text>
            </View>
            <MaterialIcons
                name={showDropdown ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                size={24}
                color={disabled ? "#ccc" : "#aaa"}
                style={{ marginLeft: 8 }}
            />
        </TouchableOpacity>

        {showDropdown && !disabled && (
            <View style={styles.dropdownOptions}>
                <ScrollView
                    style={styles.dropdownScrollView}
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={true}
                >
                    {options.map((option, index) => (
                        <TouchableOpacity
                            key={index}
                            style={[
                                styles.dropdownOption,
                                selectedValue === option && styles.selectedDropdownOption,
                            ]}
                            onPress={() => onSelect(option)}
                        >
                            <Text
                                style={[
                                    styles.dropdownOptionText,
                                    selectedValue === option &&
                                        styles.selectedDropdownOptionText,
                                ]}
                                numberOfLines={1}
                                ellipsizeMode="tail"
                            >
                                {option}
                            </Text>
                            {selectedValue === option && (
                                <MaterialIcons name="check" size={20} color="#FF7800" />
                            )}
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>
        )}
    </View>
);
  
  const renderQuestionTypeDropdown = () => {
    const currentQuestion = questions[currentQuestionIndex];
    const selectedQuestionType = questionTypes.find(
      (qt) => qt.id === currentQuestion.questionType,
    );

    return (
      <>
        <TouchableOpacity
          style={styles.questionTypeDropdown}
          onPress={() => setShowQuestionTypeModal(true)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name={selectedQuestionType?.icon}
            size={20}
            color="#FF7800"
          />
          <Text style={styles.questionTypeDropdownText} numberOfLines={1}>
            {selectedQuestionType?.name}
          </Text>
          <MaterialIcons name="arrow-drop-down" size={24} color="#aaa" />
        </TouchableOpacity>

        <Modal
          visible={showQuestionTypeModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowQuestionTypeModal(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowQuestionTypeModal(false)}
          >
            <View style={styles.questionTypeModalContent}>
              <View style={styles.questionTypeModalHeader}>
                <Text style={styles.questionTypeModalTitle}>
                  Select Question Type
                </Text>
                <TouchableOpacity
                  onPress={() => setShowQuestionTypeModal(false)}
                >
                  <MaterialIcons name="close" size={24} color="#666" />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={true}
                persistentScrollbar={true}
                style={{ maxHeight: 400 }}
              >
                {questionTypes.map((questionType) => {
                  const isSelected =
                    currentQuestion.questionType === questionType.id;
                  return (
                    <TouchableOpacity
                      key={questionType.id}
                      style={[
                        styles.questionTypeModalItem,
                        isSelected && styles.questionTypeModalItemSelected,
                      ]}
                      onPress={() => {
                        const updatedQuestions = [...questions];

                        let newOptions =
                          updatedQuestions[currentQuestionIndex].options;

                        if (
                          [
                            "multiple_choice",
                            "checkboxes",
                            "dropdown",
                          ].includes(questionType.id)
                        ) {
                          if (!newOptions || newOptions.length === 0) {
                            newOptions = ["", "", ""];
                          } else {
                            newOptions = preserveOptionsArray(newOptions);
                          }
                        }

                        updatedQuestions[currentQuestionIndex] = {
                          ...updatedQuestions[currentQuestionIndex],
                          questionType: questionType.id,
                          options: newOptions,
                        };
                        setQuestions(updatedQuestions);
                        setShowQuestionTypeModal(false);
                      }}
                    >
                      <MaterialCommunityIcons
                        name={questionType.icon}
                        size={24}
                        color={isSelected ? "#FF7800" : "#666"}
                      />
                      <View style={styles.questionTypeModalInfo}>
                        <Text
                          style={[
                            styles.questionTypeModalName,
                            isSelected && styles.questionTypeModalNameSelected,
                          ]}
                        >
                          {questionType.name}
                        </Text>
                        <Text style={styles.questionTypeModalDescription}>
                          {questionType.description}
                        </Text>
                      </View>
                      {isSelected && (
                        <MaterialIcons name="check" size={22} color="#FF7800" />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
      </>
    );
  };

  const optionBadgeColors = [
    "#00A0FF",
    "#33C37D",
    "#8B4DFF",
    "#FF94B0",
    "#FFB84D",
    "#7FB3FF",
  ];

  // ==================== RENDER ====================
  return (
    <View style={styles.container}>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.backButton}
      >
        <MaterialIcons name="arrow-back" size={28} color="#444" />
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.largeIconContainer}>
            <MaterialCommunityIcons
              name="clipboard-text-outline"
              size={50}
              color="#fff"
            />
          </View>
          <Text style={styles.mainHeading}>Create New Survey</Text>
          <Text style={styles.descriptionText}>
            Build powerful, beautiful forms that engage your audience and
            collect meaningful data.
          </Text>
          {draftId && (
            <View style={styles.draftIndicator}>
              <MaterialIcons name="edit" size={16} color="#fff" />
              <Text style={styles.draftIndicatorText}>
                Editing Draft #{getDraftDisplayText()}
              </Text>
            </View>
          )}
        </View>

        {/* BASIC INFORMATION SECTION */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderContainer}>
            <MaterialCommunityIcons
              name="information"
              size={24}
              color="#FF7800"
            />
            <View style={styles.sectionHeaderText}>
              <Text style={styles.sectionTitle}>Basic Information</Text>
              <Text style={styles.sectionSubtitle}>
                Set the foundation of your form
              </Text>
            </View>
          </View>

          <Text style={styles.inputLabel}>
            Form Heading{" "}
            {validationErrors.formHeading && (
              <Text style={styles.requiredAsterisk}>*</Text>
            )}
          </Text>
          <TextInput
            style={[
              styles.textInput,
              validationErrors.formHeading && styles.errorInput,
            ]}
            placeholder="Enter form title"
            placeholderTextColor="#aaa"
            value={formHeading}
            onChangeText={setFormHeading}
          />
          {validationErrors.formHeading && (
            <Text style={styles.errorText}>Form heading cannot be empty</Text>
          )}

          <Text style={styles.inputLabel}>
            Form Description{" "}
            {validationErrors.formDescription && (
              <Text style={styles.requiredAsterisk}>*</Text>
            )}
          </Text>
          <TextInput
            style={[
              styles.textInput,
              styles.multilineInput,
              validationErrors.formDescription && styles.errorInput,
            ]}
            placeholder="Describe the purpose of this form"
            placeholderTextColor="#aaa"
            multiline
            numberOfLines={4}
            value={formDescription}
            onChangeText={setFormDescription}
          />
          {validationErrors.formDescription && (
            <Text style={styles.errorText}>
              Form description cannot be empty
            </Text>
          )}

          <Text style={styles.inputLabel}>
            Category{" "}
            {validationErrors.category && (
              <Text style={styles.requiredAsterisk}>*</Text>
            )}
          </Text>
         {renderDropdown(
    surveyCategories,
    selectedCategory,
    showCategoryDropdown,
    setShowCategoryDropdown,
    handleCategorySelect,
    "Select Category",
    false,
    validationErrors.category
)}
          {validationErrors.category && (
            <Text style={styles.errorText}>Please select a category</Text>
          )}

          <View style={styles.settingsCard}>
            <View style={styles.settingsHeader}>
              <MaterialCommunityIcons
                name="timer-outline"
                size={22}
                color="#FF7800"
              />
              <Text style={styles.settingsTitle}>
                Estimated Completion Time
              </Text>
            </View>

            <Text style={styles.inputLabel}>Time Required (in minutes)</Text>
            <View style={styles.timeInputContainer}>
              <TextInput
                style={styles.timeInput}
                placeholder="Enter time in minutes"
                placeholderTextColor="#aaa"
                keyboardType="numeric"
                value={(estimatedTime / 60).toString()}
                onChangeText={(text) => {
                  const minutes = parseInt(text) || 0;
                  setEstimatedTime(Math.max(1, minutes) * 60);
                }}
              />
              <Text style={styles.timeUnit}>minutes</Text>
            </View>
            <Text style={styles.timeHint}>
              ⏱️ Estimated completion time: {Math.round(estimatedTime / 60)}{" "}
              minutes
            </Text>
          </View>

          <Text style={styles.inputLabel}>Form Visibility & Filters</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Public Form</Text>
            <Text style={styles.switchDescription}>Accessible to everyone</Text>
            <Switch
              trackColor={{ false: "#767577", true: "#FFD464" }}
              thumbColor={isPublicForm ? "#FF7800" : "#f4f3f4"}
              onValueChange={handlePublicFormToggle}
              value={isPublicForm}
            />
          </View>

          {/* Demographic Filters Section */}
          <View
            style={[styles.nestedCard, isPublicForm && styles.lockedSection]}
          >
            <View style={styles.sectionHeaderContainer}>
              <MaterialCommunityIcons
                name="account-filter"
                size={24}
                color="#FF7800"
              />
              <View style={styles.sectionHeaderText}>
                <Text style={styles.sectionTitle}>Demographic Filters</Text>
                <Text style={styles.sectionSubtitle}>
                  Narrowing form's reach by demographics (multiple selection
                  allowed)
                </Text>
              </View>
              {isPublicForm && (
                <View style={styles.lockBadge}>
                  <MaterialIcons name="lock" size={16} color="#fff" />
                  <Text style={styles.lockText}>Locked</Text>
                </View>
              )}
            </View>

            {isPublicForm ? (
              <View style={styles.lockedMessageContainer}>
                <MaterialIcons name="info-outline" size={24} color="#FF7800" />
                <Text style={styles.lockedMessage}>
                  Demographic filters are disabled for public forms.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.filterRow}>
                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Gender</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowGenderModal(true)}
                    >
                      <Text
                        style={
                          selectedGenders.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedGenders,
                          "Select Gender(s)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedGenders, (item) =>
                      setSelectedGenders((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((g) => g !== item);
                      }),
                    )}
                  </View>

                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Age Range</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowAgeModal(true)}
                    >
                      <Text
                        style={
                          selectedAges.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(selectedAges, "Select Age(s)")}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedAges, (item) =>
                      setSelectedAges((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((a) => a !== item);
                      }),
                    )}
                  </View>
                </View>

                <View style={styles.filterRow}>
                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Marital Status</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowMaritalStatusModal(true)}
                    >
                      <Text
                        style={
                          selectedMaritalStatuses.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedMaritalStatuses,
                          "Select Status(es)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedMaritalStatuses, (item) =>
                      setSelectedMaritalStatuses((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((m) => m !== item);
                      }),
                    )}
                  </View>

                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Location</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowLocationModal(true)}
                    >
                      <Text
                        style={
                          selectedLocations.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedLocations,
                          "Select Location(s)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedLocations, (item) =>
                      setSelectedLocations((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((l) => l !== item);
                      }),
                    )}
                  </View>
                </View>

                <View style={styles.filterRow}>
                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Education</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowEducationModal(true)}
                    >
                      <Text
                        style={
                          selectedEducations.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedEducations,
                          "Select Education(s)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedEducations, (item) =>
                      setSelectedEducations((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((e) => e !== item);
                      }),
                    )}
                  </View>

                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Profession</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowProfessionModal(true)}
                    >
                      <Text
                        style={
                          selectedProfessions.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedProfessions,
                          "Select Profession(s)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedProfessions, (item) =>
                      setSelectedProfessions((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((p) => p !== item);
                      }),
                    )}
                  </View>
                </View>

                <View style={styles.filterRow}>
                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Salary Range</Text>
                    <TouchableOpacity
                      style={styles.modalSelector}
                      onPress={() => setShowSalaryModal(true)}
                    >
                      <Text
                        style={
                          selectedSalaries.length > 0
                            ? styles.modalSelectorText
                            : styles.modalSelectorPlaceholder
                        }
                      >
                        {getSelectedDisplay(
                          selectedSalaries,
                          "Select Salary Range(s)",
                        )}
                      </Text>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color="#666"
                      />
                    </TouchableOpacity>
                    {renderSelectedChips(selectedSalaries, (item) =>
                      setSelectedSalaries((prev) => {
                        const currentArray = Array.isArray(prev) ? prev : [];
                        return currentArray.filter((s) => s !== item);
                      }),
                    )}
                  </View>

                  <View style={styles.filterInputGroup}>
                    <Text style={styles.filterLabel}>Interest & Hobbies</Text>
                    <View style={styles.dropdownContainer}>
                      <TouchableOpacity
    style={[
        styles.dropdownInput,
        isPublicForm && styles.disabledDropdown,
    ]}
    onPress={() => {
        if (isPublicForm) return;
        closeAllDropdowns();
        setShowInterestsDropdown(!showInterestsDropdown);
    }}
    disabled={isPublicForm}
    activeOpacity={0.7}
>
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        <Text
            style={[
                selectedInterests.length > 0
                    ? styles.dropdownSelected
                    : styles.dropdownPlaceholder,
                isPublicForm && styles.disabledText,
                { flex: 1 }
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
        >
            {getSelectedInterestsDisplay()}
        </Text>
    </View>
    <MaterialIcons
        name={
            showInterestsDropdown
                ? "keyboard-arrow-up"
                : "keyboard-arrow-down"
        }
        size={24}
        color={isPublicForm ? "#ccc" : "#aaa"}
        style={{ marginLeft: 8 }}
    />
</TouchableOpacity>

                      {showInterestsDropdown && !isPublicForm && (
                        <View style={styles.dropdownOptions}>
                          <ScrollView
                            style={styles.dropdownScrollView}
                            nestedScrollEnabled={true}
                            showsVerticalScrollIndicator={true}
                          >
                            {INTEREST_DATA.map((category, index) => (
                              <TouchableOpacity
                                key={category.id}
                                style={styles.dropdownOption}
                                onPress={() =>
                                  handleMainCategorySelect(category)
                                }
                              >
                                <Text style={styles.dropdownOptionText}>
                                  {category.name}
                                </Text>
                                <MaterialIcons
                                  name="chevron-right"
                                  size={20}
                                  color="#aaa"
                                />
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    {/* Selected Interests Chips */}
                    {selectedInterests.length > 0 && !isPublicForm && (
                      <View style={styles.selectedInterestsContainer}>
                        {selectedInterests.map((interest, index) => (
                          <View key={index} style={styles.interestChip}>
                            <Text style={styles.interestChipText}>
                              {interest}
                            </Text>
                            <TouchableOpacity
                              onPress={() => removeInterest(interest)}
                            >
                              <MaterialIcons
                                name="close"
                                size={16}
                                color="#FF7800"
                              />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </>
            )}
          </View>
        </View>

        {/* QUESTION BUILDER SECTION */}
        <View style={[styles.sectionCard, { marginTop: 20 }]}>
          <View style={styles.sectionHeaderContainer}>
            <MaterialCommunityIcons
              name="help-circle-outline"
              size={24}
              color="#FF7800"
            />
            <View style={styles.sectionHeaderText}>
              <Text style={styles.sectionTitle}>Question Builder</Text>
              <Text style={styles.sectionSubtitle}>
                Create and manage questions for your form
              </Text>
            </View>
            <TouchableOpacity
              style={styles.addQuestionTypeButton}
              onPress={addNewQuestion}
            >
              <Text style={styles.addQuestionTypeButtonText}>+ Question</Text>
            </TouchableOpacity>
          </View>

          {questions.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.questionNavigation}
            >
              {questions.map((question, index) => {
                const hasErrors = validationErrors.questions[index];

                return (
                  <TouchableOpacity
                    key={question.id}
                    style={[
                      styles.questionNavItem,
                      currentQuestionIndex === index &&
                        styles.activeQuestionNavItem,
                      hasErrors && styles.errorQuestionNavItem,
                    ]}
                    onPress={() => setCurrentQuestionIndex(index)}
                  >
                    <Text
                      style={[
                        styles.questionNavText,
                        currentQuestionIndex === index &&
                          styles.activeQuestionNavText,
                        hasErrors && styles.errorQuestionNavText,
                      ]}
                    >
                      Q{index + 1}
                    </Text>
                    {hasErrors && <View style={styles.questionErrorDot} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.questionCard}>
            <View style={styles.questionCardHeader}>
              <TouchableOpacity style={styles.dragHandle}>
                <MaterialIcons name="drag-handle" size={20} color="#ccc" />
              </TouchableOpacity>

              <View
                style={[
                  styles.questionNumberSquare,
                  validationErrors.questions[currentQuestionIndex] &&
                    styles.errorQuestionNumber,
                ]}
              >
                <Text style={styles.questionNumber}>
                  {currentQuestionIndex + 1}
                </Text>
              </View>

              <View style={styles.questionTitleContainer}>
                <Text style={styles.questionTitleText}>
                  Question {currentQuestionIndex + 1}
                </Text>
                <Text style={styles.questionRequiredText}>
                  {questions[currentQuestionIndex].isRequired
                    ? "Required question"
                    : "Optional question"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => removeQuestion(currentQuestionIndex)}
              >
                <MaterialIcons name="delete-outline" size={22} color="#888" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[
                styles.questionTextInput,
                validationErrors.questions[currentQuestionIndex]?.text &&
                  styles.errorInput,
              ]}
              placeholder="Enter your question"
              placeholderTextColor="#aaa"
              value={questions[currentQuestionIndex].questionText}
              onChangeText={updateQuestionText}
            />
            {validationErrors.questions[currentQuestionIndex]?.text && (
              <Text style={styles.errorText}>Question cannot be empty</Text>
            )}

            <Text style={styles.inputLabel}>Question Type</Text>
            {renderQuestionTypeDropdown()}

            {["multiple_choice", "checkboxes", "dropdown"].includes(
              questions[currentQuestionIndex].questionType,
            ) && (
              <>
                <Text style={styles.inputLabel}>
                  Options{" "}
                  {validationErrors.questions[currentQuestionIndex]
                    ?.options && <Text style={styles.requiredAsterisk}>*</Text>}
                </Text>
                {validationErrors.questions[currentQuestionIndex]?.options && (
                  <Text style={styles.errorText}>
                    All options must be filled
                  </Text>
                )}
                {questions[currentQuestionIndex].options.map(
                  (option, optionIndex) => {
                    const letter = String.fromCharCode(65 + optionIndex);
                    const badgeColor =
                      optionBadgeColors[optionIndex % optionBadgeColors.length];
                    const isEmptyOption = !option || option.trim() === "";

                    return (
                      <View
                        key={optionIndex}
                        style={[
                          styles.optionRow,
                          isEmptyOption &&
                            validationErrors.questions[currentQuestionIndex]
                              ?.options &&
                            styles.errorOptionRow,
                        ]}
                      >
                        <View
                          style={[
                            styles.optionBadge,
                            { backgroundColor: badgeColor },
                          ]}
                        >
                          <Text style={styles.optionBadgeText}>{letter}</Text>
                        </View>
                        <TextInput
                          style={[
                            styles.optionInput,
                            isEmptyOption &&
                              validationErrors.questions[currentQuestionIndex]
                                ?.options &&
                              styles.errorInput,
                          ]}
                          placeholder={`Option ${optionIndex + 1}`}
                          placeholderTextColor="#aaa"
                          value={option}
                          onChangeText={(text) =>
                            updateOptionText(optionIndex, text)
                          }
                        />
                        {questions[currentQuestionIndex].options.length > 1 && (
                          <TouchableOpacity
                            onPress={() => removeOption(optionIndex)}
                            style={styles.optionRemoveButton}
                          >
                            <MaterialIcons
                              name="close"
                              size={20}
                              color="#aaa"
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  },
                )}

                <TouchableOpacity
                  style={styles.addOptionButtonDashed}
                  onPress={addNewOption}
                >
                  <Text style={styles.addOptionTextDashed}>+ Add Option</Text>
                </TouchableOpacity>
              </>
            )}

            <Text style={[styles.inputLabel, { marginTop: 10 }]}>
              Question Settings
            </Text>
            <View style={styles.questionSettingsBox}>
              <View style={styles.settingsRow}>
                <View>
                  <Text style={styles.settingsLabel}>Required Question</Text>
                  <Text style={styles.settingsSubLabel}>
                    Users must answer this
                  </Text>
                </View>
                <Switch
                  trackColor={{ false: "#767577", true: "#FFD464" }}
                  thumbColor={
                    questions[currentQuestionIndex].isRequired
                      ? "#FF7800"
                      : "#f4f3f4"
                  }
                  onValueChange={toggleQuestionRequired}
                  value={questions[currentQuestionIndex].isRequired}
                />
              </View>

              {questions[currentQuestionIndex].media ? (
                <View style={styles.mediaPreviewRow}>
                  {questions[currentQuestionIndex].media.type === "image" ? (
                    <Image
                      source={{
                        uri: questions[currentQuestionIndex].media.uri,
                      }}
                      style={styles.mediaPreviewImage}
                    />
                  ) : (
                    <View
                      style={[
                        styles.iconPreviewBox,
                        {
                          backgroundColor:
                            questions[currentQuestionIndex].media.iconColor ||
                            "#eee",
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={
                          questions[currentQuestionIndex].media.iconName ||
                          "image-outline"
                        }
                        size={28}
                        color="#fff"
                      />
                    </View>
                  )}
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={{ fontWeight: "600" }}>
                      {questions[currentQuestionIndex].media.type === "image"
                        ? "Image attached"
                        : "Icon attached"}
                    </Text>
                    <View style={{ flexDirection: "row", marginTop: 8 }}>
                      <TouchableOpacity
                        style={[styles.changeMediaButton, { marginLeft: 8 }]}
                        onPress={removeMediaFromCurrentQuestion}
                      >
                        <Text
                          style={[
                            styles.changeMediaButtonText,
                            { color: "#FF6B6B" },
                          ]}
                        >
                          Remove
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.addImageButtonDashed}
                  onPress={openImageIconAction}
                >
                  <MaterialIcons name="image" size={18} color="#888" />
                  <Text style={styles.addImageButtonText}>
                    Add image or icon
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.addNewQuestionButton}
            onPress={addNewQuestion}
          >
            <MaterialIcons name="add" size={24} color="#fff" />
            <Text style={styles.addNewQuestionButtonText}>
              Add New Question
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomActionsContainer}>
          <TouchableOpacity
            style={[styles.previewButton, isSaving && styles.disabledButton]}
            onPress={handlePreview}
            disabled={isSaving}
          >
            <MaterialIcons name="visibility" size={20} color="#666" />
            <Text style={styles.previewButtonText}>
              {isSaving ? "Saving..." : "Preview Form"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.saveDraftButton, isSaving && styles.disabledButton]}
            onPress={handleSaveDraft}
            disabled={isSaving}
          >
            <MaterialCommunityIcons
              name="content-save-outline"
              size={20}
              color="#FF7800"
            />
            <Text style={styles.saveDraftButtonText}>
              {isSaving
                ? "Saving..."
                : draftId
                  ? "Update Draft"
                  : "Save as Draft"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* SubCategory Selection Modal */}
        <Modal
          visible={showSubCategoryModal}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setShowSubCategoryModal(false)}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setShowSubCategoryModal(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="arrow-back" size={28} color="#333" />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                Select {selectedMainCategory?.name} Interests
              </Text>
              <View style={{ width: 28 }} />
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              {selectedMainCategory?.subCategories.map((subCategory, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.subCategoryItem,
                    isSubCategorySelected(subCategory) &&
                      styles.subCategoryItemSelected,
                  ]}
                  onPress={() => handleSubCategorySelect(subCategory)}
                >
                  <MaterialIcons
                    name={
                      isSubCategorySelected(subCategory)
                        ? "check-circle"
                        : "radio-button-unchecked"
                    }
                    size={20}
                    color={
                      isSubCategorySelected(subCategory) ? "#FF7800" : "#999"
                    }
                    style={{ marginRight: 10 }}
                  />
                  <Text
                    style={[
                      styles.subCategoryText,
                      isSubCategorySelected(subCategory) &&
                        styles.subCategoryTextSelected,
                    ]}
                  >
                    {subCategory}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              onPress={() => setShowSubCategoryModal(false)}
              style={styles.modalDoneButton}
            >
              <LinearGradient
                colors={["#FF7E1D", "#FFD464"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.saveButtonGradient}
              >
                <Text style={styles.saveButtonText}>Done</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </Modal>
      </ScrollView>

      {/* Education Modal with Major Support */}
      <Modal
        visible={showEducationModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowEducationModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowEducationModal(false)} style={styles.modalCloseButton}>
              <MaterialIcons name="arrow-back" size={28} color="#333" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Select Education Level(s)</Text>
            <TouchableOpacity onPress={() => setSelectedEducations([])} style={styles.clearButton}>
              <Text style={styles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            {educationOptions.map((education, index) => {
              const isSelected = selectedEducations.includes(education);
              const requiresMajor = education === "Bachelors" || education === "Masters" || education === "PhD";
              
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.modalOptionItem,
                    isSelected && styles.modalOptionItemSelected,
                  ]}
                  onPress={() => {
                    if (requiresMajor) {
                      setShowEducationModal(false);
                      setPendingEducation(education);
                      setShowMajorModal(true);
                    } else {
                      handleEducationSelect(education);
                    }
                  }}
                >
                  <View style={styles.checkboxContainer}>
                    {isSelected ? (
                      <MaterialIcons name="check-box" size={24} color="#FF7800" />
                    ) : (
                      <View style={styles.uncheckedBox} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.modalOptionText,
                      isSelected && styles.modalOptionTextSelected,
                    ]}
                  >
                    {education}
                  </Text>
                  {requiresMajor && (
                    <MaterialIcons name="chevron-right" size={20} color="#999" />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity onPress={() => setShowEducationModal(false)} style={styles.modalDoneButton}>
            <LinearGradient
              colors={["#FF7E1D", "#FFD464"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.saveButtonGradient}
            >
              <Text style={styles.saveButtonText}>Done</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </Modal>

      <MultiSelectModal
        visible={showGenderModal}
        onClose={() => setShowGenderModal(false)}
        options={genderOptions}
        selectedValues={selectedGenders}
        onSelect={setSelectedGenders}
        title="Select Gender(s)"
      />

      <MultiSelectModal
        visible={showAgeModal}
        onClose={() => setShowAgeModal(false)}
        options={ageOptions}
        selectedValues={selectedAges}
        onSelect={setSelectedAges}
        title="Select Age Range(s)"
      />

      <MultiSelectModal
        visible={showMaritalStatusModal}
        onClose={() => setShowMaritalStatusModal(false)}
        options={maritalStatusOptions}
        selectedValues={selectedMaritalStatuses}
        onSelect={setSelectedMaritalStatuses}
        title="Select Marital Status(es)"
      />

      <MultiSelectModal
        visible={showLocationModal}
        onClose={() => setShowLocationModal(false)}
        options={pakistanCities}
        selectedValues={selectedLocations}
        onSelect={setSelectedLocations}
        title="Select Location(s)"
        searchable={true}
      />

      <MultiSelectModal
        visible={showProfessionModal}
        onClose={() => setShowProfessionModal(false)}
        options={professionOptions}
        selectedValues={selectedProfessions}
        onSelect={setSelectedProfessions}
        title="Select Profession(s)"
        searchable={true}
      />

      <MultiSelectModal
        visible={showSalaryModal}
        onClose={() => setShowSalaryModal(false)}
        options={salaryOptions}
        selectedValues={selectedSalaries}
        onSelect={setSelectedSalaries}
        title="Select Salary Range(s)"
      />

      {/* Major SubModal */}
      <MajorSubModal
        visible={showMajorModal}
        onClose={() => {
          setShowMajorModal(false);
          setPendingEducation(null);
        }}
        onSelectMajor={handleMajorSelected}
        selectedEducation={pendingEducation}
      />

      <Modal
        visible={showImageIconActionModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowImageIconActionModal(false)}
      >
        <View style={styles.actionModalOverlay}>
          <View style={styles.actionModal}>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={pickImageFromLibrary}
            >
              <MaterialIcons name="photo-library" size={22} color="#FF7800" />
              <Text style={styles.actionText}>Choose Image</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={openIconPicker}
            >
              <MaterialCommunityIcons
                name="emoticon-outline"
                size={22}
                color="#8B4DFF"
              />
              <Text style={styles.actionText}>Choose Icon</Text>
            </TouchableOpacity>
            {questions[currentQuestionIndex].media && (
              <TouchableOpacity
                style={styles.actionItem}
                onPress={removeMediaFromCurrentQuestion}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={22}
                  color="#FF6B6B"
                />
                <Text style={[styles.actionText, { color: "#FF6B6B" }]}>
                  Remove Attachment
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.actionItem, { marginTop: 8 }]}
              onPress={() => setShowImageIconActionModal(false)}
            >
              <Text style={[styles.actionText, { color: "#666" }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showIconPickerModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowIconPickerModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setShowIconPickerModal(false)}
              style={styles.modalCloseButton}
            >
              <MaterialIcons name="arrow-back" size={28} color="#333" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Choose an icon</Text>
            <View style={{ width: 28 }} />
          </View>

          <View style={{ paddingHorizontal: 10 }}>
            <Text style={{ marginBottom: 12, color: "#666" }}>
              Tap an icon to select it for this question.
            </Text>
            <View style={styles.iconGrid}>
              {ICON_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.name}
                  style={styles.iconOption}
                  onPress={() => setIconForCurrentQuestion(opt.name, opt.color)}
                >
                  <View
                    style={[
                      styles.iconOptionPreview,
                      { backgroundColor: opt.color },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={opt.name}
                      size={26}
                      color="#fff"
                    />
                  </View>
                  <Text style={styles.iconOptionLabel}>
                    {opt.name.replace(/-outline$/, "")}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

// ==================== STYLES ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F4E6",
  },
  backButton: {
    position: "absolute",
    top: 50,
    left: 20,
    zIndex: 10,
    padding: 5,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 70,
    paddingBottom: 40,
  },
  header: {
    paddingHorizontal: 10,
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 20,
  },
  largeIconContainer: {
    backgroundColor: "#FF7800",
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
    elevation: 5,
  },
  mainHeading: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 10,
    textAlign: "center",
  },
  descriptionText: {
    fontSize: 15,
    color: "#666",
    textAlign: "center",
    lineHeight: 22,
  },
  draftIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF7800",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 10,
  },
  draftIndicatorText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 5,
  },
  sectionCard: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    elevation: 3,
    marginTop: 10,
  },
  sectionHeaderContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  sectionHeaderText: {
    marginLeft: 10,
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  sectionSubtitle: {
    fontSize: 13,
    color: "#666",
  },
  addQuestionTypeButton: {
    backgroundColor: "#FF7800",
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
  },
  addQuestionTypeButtonText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 14,
  },
  inputLabel: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#555",
    marginBottom: 8,
    marginTop: 15,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: "#333",
    backgroundColor: "#f9f9f9",
  },
  multilineInput: {
    height: 100,
    textAlignVertical: "top",
    paddingTop: 12,
  },
  settingsCard: {
    backgroundColor: "#FFF8F1",
    borderRadius: 10,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: "#FFE0C0",
  },
  settingsHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  settingsTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#333",
    marginLeft: 10,
  },
  timeInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: "#f9f9f9",
    marginTop: 8,
  },
  timeInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 12,
    color: "#333",
  },
  timeUnit: {
    fontSize: 14,
    color: "#666",
    marginLeft: 8,
  },
  timeHint: {
    fontSize: 12,
    color: "#FF7800",
    marginTop: 4,
    marginLeft: 4,
    fontStyle: "italic",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f9f9f9",
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#333",
    flex: 1,
  },
  switchDescription: {
    fontSize: 14,
    color: "#666",
    marginRight: 10,
  },
  nestedCard: {
    backgroundColor: "#F8F8F8",
    borderRadius: 10,
    padding: 15,
    marginTop: 20,
    borderWidth: 1,
    borderColor: "#eee",
  },
  lockedSection: {
    backgroundColor: "#f8f8f8",
    borderColor: "#e0e0e0",
  },
  lockBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF7800",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  lockText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
    marginLeft: 4,
  },
  lockedMessageContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF2E6",
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FFD464",
  },
  lockedMessage: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: "#FF7800",
    lineHeight: 18,
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  filterInputGroup: {
    flex: 1,
    marginRight: 8,
    marginLeft: 8,
    position: "relative",
     width: '100%',
  },
  filterLabel: {
    fontSize: 12,
    color: "#333",
    marginBottom: 5,
    fontWeight: "bold",
  },
  modalSelector: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#f9f9f9",
    minHeight: 50,
  },
  modalSelectorText: {
    fontSize: 14,
    color: "#333",
    flex: 1,
  },
  modalSelectorPlaceholder: {
    fontSize: 14,
    color: "#aaa",
    flex: 1,
  },
  selectedChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    marginRight: 8,
    marginBottom: 5,
    borderWidth: 1,
    maxWidth: "100%",
  },
  chipText: {
    fontSize: 12,
    marginRight: 5,
    maxWidth: 200,
  },
  dropdownWrapper: {
    position: "relative",
    zIndex: 100,
    marginBottom: 5,
  },
  dropdownContainer: {
    position: "relative",
    marginBottom: 10,
  },
  dropdownInput: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#f9f9f9",
    zIndex: 100,
    minHeight: 50,
},
  disabledDropdown: {
    backgroundColor: "#f0f0f0",
    borderColor: "#e0e0e0",
  },
  dropdownPlaceholder: {
    fontSize: 14,
    color: "#aaa",
  },
  dropdownSelected: {
    fontSize: 14,
    color: "#333",
    fontWeight: "500",
  },
  disabledText: {
    color: "#999",
  },
  dropdownOptions: {
    position: "absolute",
    top: 55,
    left: 0,
    right: 0,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    maxHeight: 200,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 1000,
  },
  dropdownScrollView: {
    maxHeight: 198,
  },
  dropdownOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  selectedDropdownOption: {
    backgroundColor: "#FFF2E6",
  },
  dropdownOptionText: {
    fontSize: 14,
    color: "#333",
    flex: 1,
  },
  selectedDropdownOptionText: {
    color: "#FF7800",
    fontWeight: "500",
  },
  questionTypeDropdown: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FFD464",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#fff",
    marginBottom: 15,
    justifyContent: "space-between",
  },
  questionTypeDropdownText: {
    flex: 1,
    fontSize: 16,
    color: "#FF7800",
    marginLeft: 10,
  },
  questionTypeOptions: {
    maxHeight: 300,
  },
  questionTypeOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  selectedQuestionTypeOption: {
    backgroundColor: "#FFF2E6",
  },
  questionTypeIcon: {
    marginRight: 12,
  },
  questionTypeInfo: {
    flex: 1,
  },
  questionTypeName: {
    fontSize: 16,
    color: "#333",
    fontWeight: "500",
    marginBottom: 2,
  },
  selectedQuestionTypeName: {
    color: "#FF7800",
  },
  questionTypeDescription: {
    fontSize: 12,
    color: "#666",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#F8F4E6",
    paddingHorizontal: 20,
    paddingTop: 50,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalCloseButton: {
    padding: 5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
  },
  clearButton: {
    padding: 5,
  },
  clearButtonText: {
    color: "#FF7800",
    fontSize: 16,
    fontWeight: "600",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    paddingHorizontal: 10,
    marginBottom: 15,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: "#333",
  },
  clearSearchButton: {
    padding: 5,
  },
  selectAllContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  selectAllButton: {
    padding: 8,
  },
  selectAllText: {
    color: "#FF7800",
    fontSize: 14,
    fontWeight: "600",
  },
  selectedCountBadge: {
    backgroundColor: "#FF7800",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  selectedCountText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  modalContent: {
    paddingBottom: 20,
  },
  modalOptionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    paddingHorizontal: 15,
    backgroundColor: "#fff",
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  modalOptionItemSelected: {
    backgroundColor: "#FFF2E6",
    borderColor: "#FFD464",
  },
  checkboxContainer: {
    width: 24,
    marginRight: 12,
  },
  uncheckedBox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: "#ccc",
    borderRadius: 4,
    backgroundColor: "#fff",
  },
  modalOptionText: {
    fontSize: 16,
    color: "#333",
    flex: 1,
  },
  modalOptionTextSelected: {
    color: "#FF7800",
    fontWeight: "500",
  },
  noResultsContainer: {
    padding: 30,
    alignItems: "center",
  },
  noResultsText: {
    fontSize: 16,
    color: "#999",
    marginTop: 10,
  },
  categoriesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingBottom: 20,
  },
  categoryCard: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eee",
    position: "relative",
  },
  categoryIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  categoryBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  categoryBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  subCategoriesContainer: {
    paddingBottom: 20,
  },
  subCategoryItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 15,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  subCategoryItemSelected: {
    backgroundColor: "#FFF2E6",
    borderColor: "#FFD464",
  },
  subCategoryItemText: {
    fontSize: 15,
    color: "#333",
    flex: 1,
  },
  subCategoryItemTextSelected: {
    color: "#FF7800",
    fontWeight: "500",
  },
  selectedPanel: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 12,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#FFD464",
    maxHeight: 150,
  },
  selectedPanelHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  selectedPanelTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  clearAllText: {
    fontSize: 12,
    color: "#FF7800",
    fontWeight: "600",
  },
  selectedPanelScroll: {
    flexDirection: "row",
  },
  selectedPanelContent: {
    paddingRight: 20,
  },
  categoryChipGroup: {
    marginRight: 16,
  },
  categoryChipHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 4,
  },
  categoryChipHeaderText: {
    fontSize: 10,
    fontWeight: "600",
    marginLeft: 4,
  },
  selectedInterestsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 8,
  },
  interestChip: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: 'nowrap', 
    backgroundColor: "#FFF2E6",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    marginRight: 8,
    marginBottom: 5,
    borderWidth: 1,
    borderColor: "#FFD464",
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  interestChipText: {
    fontSize: 12,
    color: "#FF7800",
    marginRight: 6,
    flexShrink: 1,
  },
  modalDoneButton: {
    marginTop: 20,
    marginBottom: 30,
  },
  saveButtonGradient: {
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  questionNavigation: {
    flexDirection: "row",
    marginBottom: 15,
  },
  questionNavItem: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#f0f0f0",
    borderRadius: 20,
    marginRight: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  activeQuestionNavItem: {
    backgroundColor: "#FF7800",
  },
  questionNavText: {
    fontSize: 14,
    color: "#666",
    fontWeight: "500",
  },
  activeQuestionNavText: {
    color: "#fff",
  },
  questionNavIcon: {
    marginLeft: 4,
  },
  questionCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 18,
    marginTop: 20,
    elevation: 3,
    borderWidth: 1.2,
    borderColor: "#F2ECE6",
  },
  questionCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  dragHandle: {
    paddingRight: 8,
    paddingVertical: 2,
  },
  questionNumberSquare: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "#FF7800",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  questionTitleContainer: {
    flex: 1,
  },
  questionTitleText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#222",
  },
  questionRequiredText: {
    fontSize: 12,
    color: "#666",
  },
  deleteButton: {
    paddingLeft: 12,
  },
  questionTextInput: {
    borderWidth: 1,
    borderColor: "#EEE",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: "#333",
    backgroundColor: "#fff",
    marginBottom: 12,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    backgroundColor: "#fff",
  },
  optionBadge: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  optionBadgeText: {
    color: "#fff",
    fontWeight: "bold",
  },
  optionInput: {
    flex: 1,
    fontSize: 16,
    color: "#333",
    paddingVertical: 5,
  },
  optionRemoveButton: {
    marginLeft: 10,
  },
  addOptionButtonDashed: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    marginTop: 10,
    marginBottom: 20,
    borderWidth: 1.2,
    borderStyle: "dashed",
    borderColor: "#DDD",
    borderRadius: 12,
    backgroundColor: "#FFF",
  },
  addOptionTextDashed: {
    fontSize: 16,
    color: "#666",
  },
  questionSettingsBox: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    elevation: 1,
  },
  settingsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  settingsLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#222",
  },
  subCategoryTextSelected: {
    color: "#FF7800",
    fontWeight: "500",
  },
  settingsSubLabel: {
    fontSize: 12,
    color: "#666",
  },
  addImageButtonDashed: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#DDD",
    borderRadius: 10,
    backgroundColor: "#fff",
    marginBottom: 12,
  },
  addImageButtonText: {
    marginLeft: 8,
    color: "#666",
  },
  mediaPreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    borderRadius: 10,
    backgroundColor: "#fff",
    marginBottom: 12,
    overflow: "hidden",
  },
  mediaPreviewImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: "#eee",
  },
  iconPreviewBox: {
    width: 64,
    height: 64,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  changeMediaButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 72,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF2E6",
    borderWidth: 1,
    borderColor: "#FFD464",
    flexShrink: 0,
  },
  changeMediaButtonText: {
    color: "#FF7800",
    fontWeight: "700",
    fontSize: 14,
  },
  addNewQuestionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF7800",
    borderRadius: 15,
    paddingVertical: 15,
    marginTop: 20,
    elevation: 3,
  },
  addNewQuestionButtonText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 18,
    marginLeft: 10,
  },
  bottomActionsContainer: {
    marginBottom: 20,
  },
  previewButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingVertical: 15,
    marginTop: 20,
    borderWidth: 1.5,
    borderColor: "#FFD464",
    elevation: 1,
  },
  disabledButton: {
    opacity: 0.6,
  },
  subCategoryText: {
    fontSize: 16,
    color: "#333",
    flex: 1,
  },
  previewButtonText: {
    color: "#666",
    fontWeight: "bold",
    fontSize: 16,
    marginLeft: 10,
  },
  saveDraftButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingVertical: 15,
    marginTop: 15,
    borderWidth: 1.5,
    borderColor: "#FFD464",
    elevation: 1,
  },
  saveDraftButtonText: {
    color: "#FF7800",
    fontWeight: "bold",
    fontSize: 16,
    marginLeft: 10,
  },
  actionModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  actionModal: {
    backgroundColor: "#fff",
    padding: 16,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  actionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  actionText: {
    marginLeft: 12,
    fontSize: 16,
    color: "#222",
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  iconOption: {
    width: "30%",
    marginBottom: 18,
    alignItems: "center",
  },
  iconOptionPreview: {
    width: 64,
    height: 64,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  iconOptionLabel: {
    marginTop: 8,
    color: "#666",
    fontSize: 12,
    textAlign: "center",
  },
  requiredAsterisk: {
    color: "#FF6B6B",
    fontWeight: "bold",
  },
  errorInput: {
    borderColor: "#FF6B6B",
    backgroundColor: "#FFF5F5",
  },
  errorText: {
    color: "#FF6B6B",
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
    fontWeight: "500",
  },
  errorQuestionNavItem: {
    borderColor: "#FF6B6B",
    borderWidth: 1,
  },
  errorQuestionNavText: {
    color: "#FF6B6B",
  },
  errorQuestionNumber: {
    backgroundColor: "#FF6B6B",
  },
  errorOptionRow: {
    borderColor: "#FF6B6B",
    backgroundColor: "#f5f8ffff",
  },
  questionErrorDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF6B6B",
  },

  selectedPanelFixed: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 10,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#FFD464",
    height: 180,
    width: "100%",
  },
  selectedPanelHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  selectedPanelTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#333",
  },
  clearAllText: {
    fontSize: 11,
    color: "#FF7800",
    fontWeight: "600",
  },
  selectedPanelVerticalScroll: {
    flex: 1,
  },
  selectedPanelHorizontalScroll: {
    flexDirection: "row",
  },
  selectedPanelHorizontalContent: {
    paddingRight: 8,
    paddingBottom: 4,
  },
  categoryColumn: {
    width: 150,
    marginRight: 8,
    backgroundColor: "#f9f9f9",
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  categoryColumnHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 6,
  },
  categoryColumnHeaderText: {
    fontSize: 10,
    fontWeight: "600",
    marginLeft: 3,
    flex: 1,
  },
  interestChipFixed: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 5,
    borderWidth: 1,
    width: "100%",
  },
  interestChipFixedText: {
    fontSize: 11,
    marginRight: 4,
    flex: 1,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  questionTypeModalContent: {
    width: "90%",
    maxWidth: 400,
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 20,
    maxHeight: 500,
  },
  questionTypeModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  questionTypeModalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  questionTypeModalItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  questionTypeModalItemSelected: {
    backgroundColor: "#FFF2E6",
  },
  questionTypeModalInfo: {
    flex: 1,
    marginLeft: 12,
  },
  questionTypeModalName: {
    fontSize: 16,
    color: "#333",
    fontWeight: "500",
  },
  questionTypeModalNameSelected: {
    color: "#FF7800",
  },
  questionTypeModalDescription: {
    fontSize: 12,
    color: "#666",
    marginTop: 2,
  },
});

export default CreateNewSurveyScreen;