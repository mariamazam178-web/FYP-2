import React, { useState } from 'react';
import { 
    StyleSheet, 
    View, 
    Text, 
    ScrollView, 
    TouchableOpacity, 
    Alert, 
    Platform,
    Modal,
    TextInput
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import AsyncStorage from '@react-native-async-storage/async-storage'; 
import { supabase } from '../../supabaseClient'; 
import { REST_API_URL, API_HEADERS } from '../../config';

// --- DATA ---

// Education Levels
const educationLevels = [
    'Matric/O-Levels', 
    'Intermediate/A-Levels', 
    'Bachelors', 
    'Masters', 
    'PhD'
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

// 🔥 EXPANDED PROFESSIONS LIST (150+ professions)
const professions = [
    // Healthcare & Medical
    "Doctor", "Surgeon", "Dentist", "Cardiologist", "Pediatrician", "Dermatologist", "Psychiatrist", "Psychologist", "Therapist", "Counselor", 
    "Nurse", "Pharmacist", "Veterinarian", "Physiotherapist", "Nutritionist", "Dietitian", "Optometrist", "Radiologist", "Anesthesiologist", "Paramedic",
    "Medical Assistant", "Lab Technician", "Midwife", "Chiropractor", "Speech Therapist", "Occupational Therapist", "Homeopath", "Acupuncturist",
    
    // Engineering
    "Software Engineer", "Civil Engineer", "Mechanical Engineer", "Electrical Engineer", "Electronics Engineer", "Chemical Engineer", 
    "Aerospace Engineer", "Biomedical Engineer", "Environmental Engineer", "Industrial Engineer", "Architect", "Urban Planner", 
    "Structural Engineer", "Petroleum Engineer", "Mining Engineer", "Nuclear Engineer", "Robotics Engineer", "Telecom Engineer",
    
    // IT & Technology
    "Software Developer", "Web Developer", "Mobile App Developer", "Frontend Developer", "Backend Developer", "Full Stack Developer", 
    "DevOps Engineer", "Data Scientist", "Data Analyst", "Machine Learning Engineer", "AI Specialist", "Cybersecurity Analyst", 
    "Network Administrator", "System Administrator", "Database Administrator", "Cloud Architect", "IT Manager", "IT Consultant", 
    "QA Tester", "UX/UI Designer", "Game Developer", "Blockchain Developer", "IT Support Specialist",
    
    // Business & Management
    "Business Owner", "Entrepreneur", "CEO", "CFO", "CTO", "COO", "Project Manager", "Product Manager", "Operations Manager", 
    "Business Analyst", "Management Consultant", "HR Manager", "Recruiter", "Training Manager", "Administrative Assistant",
    "Office Manager", "Executive Assistant", "Business Development Manager", "Sales Manager", "Marketing Manager", "Brand Manager",
    
    // Finance & Accounting
    "Accountant", "Financial Analyst", "Investment Banker", "Stock Broker", "Financial Advisor", "Tax Consultant", "Auditor", 
    "Bookkeeper", "Banker", "Loan Officer", "Insurance Agent", "Actuary", "Economist", "Statistician",
    
    // Education
    "Teacher", "Professor", "Lecturer", "School Principal", "Vice Principal", "Education Consultant", "Curriculum Developer", 
    "Librarian", "Teaching Assistant", "Tutor", "Early Childhood Educator", "Special Education Teacher", "University Dean",
    
    // Arts & Entertainment
    "Artist", "Musician", "Singer", "Actor", "Dancer", "Writer", "Author", "Poet", "Journalist", "Editor", "Content Writer", 
    "Copywriter", "Graphic Designer", "Animator", "Video Editor", "Photographer", "Videographer", "Film Director", "Producer",
    "Music Composer", "Sound Engineer", "Voice Actor", "Influencer", "Content Creator", "Blogger", "YouTuber", "Podcaster",
    
    // Law & Legal
    "Lawyer", "Advocate", "Legal Advisor", "Judge", "Paralegal", "Legal Assistant", "Notary Public", "Corporate Lawyer",
    "Criminal Lawyer", "Family Lawyer", "Human Rights Lawyer", "Intellectual Property Lawyer",
    
    // Sales & Marketing
    "Sales Representative", "Sales Executive", "Account Executive", "Marketing Executive", "Social Media Manager", 
    "Digital Marketing Specialist", "SEO Specialist", "Content Marketer", "Email Marketer", "PR Specialist", 
    "Media Planner", "Market Research Analyst", "Advertising Manager", "Copywriter", "Creative Director",
    
    // Customer Service
    "Customer Service Representative", "Call Center Agent", "Support Specialist", "Help Desk Technician", 
    "Client Services Manager", "Customer Success Manager", "Technical Support Engineer",
    
    // Skilled Trades
    "Electrician", "Plumber", "Carpenter", "Mason", "Painter", "Welder", "Mechanic", "Auto Technician", "Tailor", 
    "Chef", "Baker", "Butcher", "Farmer", "Gardener", "Landscaper", "Construction Worker", "Driver", "Pilot",
    
    // Hospitality & Tourism
    "Hotel Manager", "Restaurant Manager", "Chef", "Waiter", "Bartender", "Travel Agent", "Tour Guide", "Flight Attendant", 
    "Pilot", "Event Planner", "Wedding Planner", "Caterer", "Housekeeper",
    
    // Government & Public Service
    "Civil Servant", "Government Officer", "Police Officer", "Firefighter", "Military Personnel", "Postal Worker", 
    "Social Worker", "Public Health Official", "Diplomat", "Ambassador", "Politician", "City Planner",
    
    // Science & Research
    "Scientist", "Researcher", "Biologist", "Chemist", "Physicist", "Geologist", "Astronomer", "Environmental Scientist", 
    "Lab Technician", "Forensic Scientist", "Marine Biologist", "Microbiologist", "Geneticist", "Neuroscientist",
    
    // Sports & Fitness
    "Athlete", "Sports Coach", "Fitness Trainer", "Gym Instructor", "Yoga Teacher", "Personal Trainer", "Sports Therapist", 
    "Referee", "Umpire", "Sports Commentator", "Professional Player",
    
    // Media & Communication
    "Journalist", "News Anchor", "Reporter", "Radio Jockey", "TV Host", "Public Relations Officer", "Communications Specialist",
    "Media Analyst", "Social Media Influencer", "Brand Ambassador",
    
    // Real Estate
    "Real Estate Agent", "Property Manager", "Real Estate Broker", "Property Developer", "Real Estate Consultant",
    "Appraiser", "Real Estate Investor",
    
    // Logistics & Supply Chain
    "Logistics Manager", "Supply Chain Manager", "Procurement Officer", "Warehouse Manager", "Inventory Controller",
    "Fleet Manager", "Shipping Coordinator", "Customs Officer", "Delivery Driver",
    
    // Other Common Professions
    "Freelancer", "Consultant", "Homemaker", "Housewife", "Retired", "Student", "Unemployed", "Volunteer", 
    "Self-Employed", "Small Business Owner", "Shopkeeper", "Vendor", "Merchant", "Trader", "Entrepreneur",
    "Virtual Assistant", "Remote Worker", "Gig Worker", "Rideshare Driver", "Food Delivery Rider"
].sort();

const ProfessionalInfoScreen = ({ navigation }) => {
    const currentStep = 3;
    const totalSteps = 4;
    const progress = (currentStep / totalSteps) * 100;
    
    // ========== STATE VARIABLES ==========
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [education, setEducation] = useState('');
    const [major, setMajor] = useState('');
    const [profession, setProfession] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    
    // Dropdown states
    const [isEducationOpen, setIsEducationOpen] = useState(false);
    const [isMajorOpen, setIsMajorOpen] = useState(false);
    const [isProfessionOpen, setIsProfessionOpen] = useState(false);
    
    // Major modal state
    const [showMajorModal, setShowMajorModal] = useState(false);
    const [pendingEducation, setPendingEducation] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [filteredMajors, setFilteredMajors] = useState(MAJORS_LIST);
    
    // Conditional visibility for Major field
    const [isMajorVisible, setIsMajorVisible] = useState(false);
    
    // Error states
    const [educationError, setEducationError] = useState('');
    const [professionError, setProfessionError] = useState('');
    
    // ========== HELPER FUNCTIONS ==========
    const formatIncome = (amount) => {
        if (!amount || amount === 0) return "0";
        return `Rs ${amount.toLocaleString()}`;
    };
    
    const closeAllDropdowns = () => {
        setIsEducationOpen(false);
        setIsMajorOpen(false);
        setIsProfessionOpen(false);
    };
    
    // Filter majors based on search
    React.useEffect(() => {
        if (searchQuery.trim() === "") {
            setFilteredMajors(MAJORS_LIST);
        } else {
            const filtered = MAJORS_LIST.filter(major =>
                major.toLowerCase().includes(searchQuery.toLowerCase())
            );
            setFilteredMajors(filtered);
        }
    }, [searchQuery]);
    
    // ========== VALIDATION ==========
    const validateForm = () => {
        let isValid = true;
        
        if (!education.trim()) {
            setEducationError('Please select education level');
            isValid = false;
        } else {
            setEducationError('');
        }
        
        if (!profession.trim()) {
            setProfessionError('Please select profession');
            isValid = false;
        } else {
            setProfessionError('');
        }
        
        return isValid;
    };
    
    // ========== SELECT HANDLERS ==========
    const handleSelectOption = (type, value) => {
        if (isLoading) return;

        if (type === 'education') {
            // Check if this education requires a major
            const requiresMajor = value === 'Bachelors' || value === 'Masters' || value === 'PhD';
            
            if (requiresMajor) {
                // Open major modal
                setPendingEducation(value);
                setShowMajorModal(true);
            } else {
                // Direct selection for non-major educations
                setEducation(value);
                setIsEducationOpen(false);
                setEducationError('');
                setIsMajorVisible(false);
                setMajor('');
            }
        } else if (type === 'major') {
            // Combine education and major
            const combinedEducation = `${pendingEducation} - ${value}`;
            setEducation(combinedEducation);
            setIsEducationOpen(false);
            setEducationError('');
            setIsMajorVisible(true);
            setMajor(value);
            setShowMajorModal(false);
            setPendingEducation('');
            setSearchQuery('');
        } else if (type === 'profession') {
            setProfession(value);
            setIsProfessionOpen(false);
            setProfessionError('');
        }
    };
    
    // ========== SAVE FUNCTION ==========
    const handleSave = async () => {
        console.log('Saving professional info...');
        console.log('Monthly income value:', monthlyIncome);
        console.log('Type of monthlyIncome:', typeof monthlyIncome);
        
        if (!validateForm()) {
            Alert.alert("Validation Error", "Please fill all required fields");
            return;
        }
        
        setIsLoading(true);
        
        try {
            // Get profile ID
            const profileId = await AsyncStorage.getItem('currentProfileId');
            if (!profileId) {
                Alert.alert("Error", "Profile ID not found. Please complete previous steps.");
                setIsLoading(false);
                return;
            }
            
            // Get session
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            if (sessionError || !session?.access_token) {
                Alert.alert("Session Error", "Please login again");
                setIsLoading(false);
                return;
            }
            
            // Prepare data
            const profileData = {
                education: education,
                major: major || null,
                profession: profession,
                monthly_income: monthlyIncome,
                profile_completed_step: 3
            };
            
            console.log('Sending to Supabase:', profileData);
            
            // Update profile in Supabase
            const response = await fetch(`${REST_API_URL}?id=eq.${profileId}`, {
                method: 'PATCH',
                headers: API_HEADERS(session.access_token),
                body: JSON.stringify(profileData),
            });
            
            if (response.ok) {
                console.log('✅ Profile updated successfully');
                Alert.alert("Success", "Professional information saved!");
                navigation.navigate('InterestAndHobbies');
            } else {
                const errorText = await response.text();
                console.error('❌ Supabase error:', response.status, errorText);
                Alert.alert("Save Error", `Failed to save (${response.status})`);
            }
            
        } catch (error) {
            console.error('Unexpected error:', error);
            Alert.alert("Error", "Something went wrong. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };
    
    // ========== RENDER ==========
    return (
        <View style={styles.container}>
            
            {/* 1. TOP NAVIGATION AND PROGRESS BAR (Step 3/4) */}
            <View style={styles.topNav}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.navIcon} disabled={isLoading}>
                    <MaterialIcons name="keyboard-arrow-left" size={30} color="#FF7E1D" />
                </TouchableOpacity>

                <View style={styles.progressBarContainer}>
                    <View style={styles.progressBarTrack}>
                        <LinearGradient
                            colors={['#FF7E1D', '#FFD464']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={[styles.progressBarFill, { width: `${progress}%` }]}
                        />
                    </View>
                    <Text style={styles.stepText}>
                        Progress: <Text style={{fontWeight: 'bold', color: '#FF7E1D'}}>Step {currentStep}</Text> of {totalSteps}
                    </Text>
                </View>

                <View style={styles.navIcon}>
                    <View style={{ width: 30 }} /> 
                </View>
            </View>
            
            {/* 2. Main Content Scrollable Area */}
            <ScrollView contentContainerStyle={styles.scrollContent}>
                
                <View style={styles.card}>
                    
                    <View style={styles.cardHeader}>
                        <LinearGradient
                            colors={['#FF7E1D', '#FFD464']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.iconGradientContainer}
                        >
                            <MaterialIcons name="info-outline" size={24} color="#fff" />
                        </LinearGradient>
                        <Text style={styles.cardTitle}>Professional Info</Text>
                    </View>
                    
                    {/* 1. Education Dropdown */}
                    <Text style={styles.inputLabel}>
                        <MaterialCommunityIcons name="school" size={16} color="#FF7E1D" /> Education
                    </Text>
                    <TouchableOpacity 
                        onPress={() => { closeAllDropdowns(); setIsEducationOpen(!isEducationOpen); }} 
                        style={[styles.dropdownInput, educationError && styles.inputErrorBorder]}
                        disabled={isLoading}
                    >
                        <Text style={education ? styles.dropdownText : styles.placeholderText}>
                            {education || "Select highest education level"}
                        </Text>
                        <MaterialIcons 
                            name={isEducationOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} 
                            size={20} 
                            color="#333" 
                        />
                    </TouchableOpacity>
                    {educationError ? <Text style={styles.errorText}>{educationError}</Text> : null}
                    
                    {/* Education Options List */}
                    {isEducationOpen && (
                        <ScrollView 
                            style={styles.optionsContainer} 
                            nestedScrollEnabled={true}
                            indicatorStyle="white" 
                        >
                            {educationLevels.map((level, index) => (
                                <TouchableOpacity 
                                    key={index}
                                    style={styles.optionItem}
                                    onPress={() => handleSelectOption('education', level)}
                                >
                                    <Text style={styles.optionText}>{level}</Text>
                                    {education === level && <MaterialIcons name="check" size={18} color="#FF7E1D" />}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    )}
                    
                    {/* 2. Major Dropdown (Conditional) - Now displays the selected major if present */}
                    {isMajorVisible && major && (
                        <View style={styles.majorContainer}>
                            <Text style={styles.inputLabel}>
                                <MaterialIcons name="class" size={16} color="#FF7E1D" /> Major
                            </Text>
                            <View style={styles.majorDisplayBox}>
                                <Text style={styles.majorDisplayText}>{major}</Text>
                            </View>
                        </View>
                    )}

                    {/* 3. Profession Dropdown */}
                    <Text style={styles.inputLabel}>
                        <MaterialIcons name="work" size={16} color="#FF7E1D" /> Profession
                    </Text>
                    <TouchableOpacity 
                        onPress={() => { closeAllDropdowns(); setIsProfessionOpen(!isProfessionOpen); }} 
                        style={[styles.dropdownInput, professionError && styles.inputErrorBorder]}
                        disabled={isLoading}
                    >
                        <Text style={profession ? styles.dropdownText : styles.placeholderText}>
                            {profession || "Select Profession"}
                        </Text>
                        <MaterialIcons 
                            name={isProfessionOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} 
                            size={20} 
                            color="#333" 
                        />
                    </TouchableOpacity>
                    {professionError ? <Text style={styles.errorText}>{professionError}</Text> : null}
                    
                    {/* Profession Options List */}
                    {isProfessionOpen && (
                        <ScrollView 
                            style={[styles.optionsContainer, styles.professionOptions]} 
                            nestedScrollEnabled={true}
                            indicatorStyle="white" 
                        >
                            {professions.map((job, index) => (
                                <TouchableOpacity 
                                    key={index}
                                    style={styles.optionItem}
                                    onPress={() => handleSelectOption('profession', job)}
                                >
                                    <Text style={styles.optionText}>{job}</Text>
                                    {profession === job && <MaterialIcons name="check" size={18} color="#FF7E1D" />}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    )}
                    
                    {/* 4. Monthly Income Slider */}
                    <View style={styles.salaryContainer}>
                        <View style={styles.salaryHeader}>
                            <MaterialIcons name="account-balance-wallet" size={20} color="#FF7E1D" />
                            <Text style={styles.salaryTitle}>Monthly Income (PKR)</Text>
                        </View>
                        
                        <View style={styles.incomeDisplayContainer}>
                            <Text style={styles.incomeValueText}>
                                {monthlyIncome === 0 ? "0" : `Rs ${monthlyIncome.toLocaleString()}`}
                            </Text>
                            <Text style={styles.incomeUnitText}>
                                {monthlyIncome === 0 ? "Slide to set income" : "per month"}
                            </Text>
                        </View>

                        <Slider
                            style={styles.slider}
                            minimumValue={0}
                            maximumValue={500000}
                            step={10000}
                            value={monthlyIncome}
                            onValueChange={setMonthlyIncome}
                            minimumTrackTintColor="#FF7E1D"
                            maximumTrackTintColor="#F7E0C1"
                            thumbTintColor={Platform.select({ ios: '#FF7E1D', android: '#FF7E1D' })}
                            disabled={isLoading}
                        />
                        
                        <View style={styles.sliderLabels}>
                            <View style={styles.sliderLabelItem}>
                                <Text style={styles.sliderLabelValue}>Rs 0</Text>
                                <Text style={styles.sliderLabelText}>Min</Text>
                            </View>
                            <View style={styles.sliderLabelItem}>
                                <Text style={styles.sliderLabelValue}>Rs 500k</Text>
                                <Text style={styles.sliderLabelText}>Max</Text>
                            </View>
                        </View>

                        {/* Quick Select Buttons */}
                        <View style={styles.quickSelectContainer}>
                            <TouchableOpacity 
                                style={[styles.quickSelectBtn, monthlyIncome === 50000 && styles.quickSelectActive]}
                                onPress={() => setMonthlyIncome(50000)}
                            >
                                <Text style={[styles.quickSelectText, monthlyIncome === 50000 && styles.quickSelectTextActive]}>50k</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.quickSelectBtn, monthlyIncome === 100000 && styles.quickSelectActive]}
                                onPress={() => setMonthlyIncome(100000)}
                            >
                                <Text style={[styles.quickSelectText, monthlyIncome === 100000 && styles.quickSelectTextActive]}>100k</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.quickSelectBtn, monthlyIncome === 200000 && styles.quickSelectActive]}
                                onPress={() => setMonthlyIncome(200000)}
                            >
                                <Text style={[styles.quickSelectText, monthlyIncome === 200000 && styles.quickSelectTextActive]}>200k</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.quickSelectBtn, monthlyIncome === 300000 && styles.quickSelectActive]}
                                onPress={() => setMonthlyIncome(300000)}
                            >
                                <Text style={[styles.quickSelectText, monthlyIncome === 300000 && styles.quickSelectTextActive]}>300k</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.quickSelectBtn, monthlyIncome === 400000 && styles.quickSelectActive]}
                                onPress={() => setMonthlyIncome(400000)}
                            >
                                <Text style={[styles.quickSelectText, monthlyIncome === 400000 && styles.quickSelectTextActive]}>400k</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Save Button */}
                    <TouchableOpacity 
                        onPress={handleSave} 
                        style={styles.saveButtonContainer}
                        disabled={isLoading}
                    >
                        <LinearGradient
                            colors={['#FF7E1D', '#FFD464']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[styles.saveButtonGradient, isLoading && { opacity: 0.6 }]}
                        >
                            <MaterialIcons name={isLoading ? "cloud-upload" : "check"} size={20} color="#fff" />
                            <Text style={styles.saveButtonText}>{isLoading ? 'Updating...' : 'Save & Continue'}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </View>

                <View style={{ height: 40 }} />
                
            </ScrollView>

            {/* Major Selection Modal */}
            <Modal
                visible={showMajorModal}
                animationType="slide"
                transparent={false}
                onRequestClose={() => {
                    setShowMajorModal(false);
                    setPendingEducation('');
                    setSearchQuery('');
                }}
            >
                <View style={styles.modalContainer}>
                    <View style={styles.modalHeader}>
                        <TouchableOpacity 
                            onPress={() => {
                                setShowMajorModal(false);
                                setPendingEducation('');
                                setSearchQuery('');
                            }} 
                            style={styles.modalCloseButton}
                        >
                            <MaterialIcons name="arrow-back" size={28} color="#333" />
                        </TouchableOpacity>
                        <Text style={styles.modalTitle}>Select Major for {pendingEducation}</Text>
                        <View style={{ width: 28 }} />
                    </View>

                    {/* Search Bar */}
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
                            filteredMajors.map((majorItem, index) => (
                                <TouchableOpacity
                                    key={index}
                                    style={styles.modalOptionItem}
                                    onPress={() => handleSelectOption('major', majorItem)}
                                >
                                    <MaterialIcons name="school" size={20} color="#FF7E1D" style={{ marginRight: 12 }} />
                                    <Text style={styles.modalOptionText}>{majorItem}</Text>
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

                    <TouchableOpacity 
                        onPress={() => {
                            setShowMajorModal(false);
                            setPendingEducation('');
                            setSearchQuery('');
                        }} 
                        style={styles.modalDoneButton}
                    >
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
        </View>
    );
};

// ========== STYLES ==========
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FCF3E7',
    },
    topNav: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 50,
        paddingHorizontal: 15,
        paddingBottom: 10,
    },
    navIcon: { padding: 5, },
    progressBarContainer: {
        flex: 1,
        alignItems: 'center',
        marginHorizontal: 10,
    },
    stepText: {
        fontSize: 12,
        color: '#666',
        marginTop: 4,
        fontWeight: '500',
    },
    progressBarTrack: {
        width: '100%',
        height: 6,
        backgroundColor: '#F7E0C1',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    scrollContent: {
        paddingHorizontal: 20,
        alignItems: 'center',
        paddingBottom: 40,
    },
    card: {
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 25,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
    },
    iconGradientContainer: {
        padding: 8,
        borderRadius: 10,
        marginRight: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
    },
    inputLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: '#666', 
        marginTop: 10,
        marginBottom: 4,
    },
    majorContainer: {
        marginTop: 10, 
    },
    majorDisplayBox: {
        width: '100%',
        backgroundColor: '#FFF2E6',
        borderRadius: 10,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#FFD464',
    },
    majorDisplayText: {
        fontSize: 16,
        color: '#FF7E1D',
        fontWeight: '500',
    },
    dropdownInput: { 
        width: '100%',
        height: 45,
        backgroundColor: '#f7f7f7',
        borderRadius: 10,
        paddingHorizontal: 15,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1, 
        borderColor: '#f7f7f7', 
        zIndex: 10, 
    },
    dropdownText: {
        fontSize: 16,
        color: '#333',
        fontWeight: '500',
    },
    placeholderText: { 
        fontSize: 16,
        color: '#999',
    },
    optionsContainer: {
        width: '100%',
        maxHeight: 220, 
        backgroundColor: '#fff',
        borderColor: '#E0E0E0',
        borderWidth: 1,
        borderRadius: 10,
        marginTop: -5, 
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 5,
        elevation: 3,
        overflow: 'hidden',
        paddingHorizontal: 5,
        paddingVertical: 5,
        zIndex: 5, 
    },
    professionOptions: {
        maxHeight: 300,
    },
    optionItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f7f7f7',
    },
    optionText: {
        fontSize: 15,
        color: '#333',
    },
    salaryContainer: {
        marginTop: 20,
        padding: 16,
        backgroundColor: '#FFF9F0',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FFE0BF',
    },
    salaryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 15,
    },
    salaryTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
        marginLeft: 8,
    },
    incomeDisplayContainer: {
        alignItems: 'center',
        marginBottom: 15,
        backgroundColor: '#fff',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FFD464',
    },
    incomeValueText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#FF7E1D', 
    },
    incomeUnitText: {
        fontSize: 14,
        color: '#666',
        marginTop: 2,
    },
    slider: {
        width: '100%',
        height: 40,
        marginBottom: 5,
    },
    sliderLabels: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    sliderLabelItem: {
        alignItems: 'center',
    },
    sliderLabelValue: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
    },
    sliderLabelText: {
        fontSize: 12,
        color: '#999',
    },
    quickSelectContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        flexWrap: 'wrap',
    },
    quickSelectBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: '#fff',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#FFD464',
        marginBottom: 5,
    },
    quickSelectActive: {
        backgroundColor: '#FF7E1D',
        borderColor: '#FF7E1D',
    },
    quickSelectText: {
        fontSize: 12,
        color: '#666',
        fontWeight: '500',
    },
    quickSelectTextActive: {
        color: '#fff',
    },
    inputErrorBorder: {
        borderColor: '#FF3B30',
        backgroundColor: '#FFF8F8',
    },
    errorText: {
        fontSize: 12,
        color: '#FF3B30',
        marginTop: 2,
        marginBottom: 8,
        fontWeight: '500',
    },
    saveButtonContainer: {
        marginTop: 30,
        alignSelf: 'flex-start',
        width: '100%',
    },
    saveButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 30,
        borderRadius: 30,
        shadowColor: '#FF7E1D',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 5,
        elevation: 5,
    },
    saveButtonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
        marginLeft: 8,
    },
    // Modal Styles
    modalContainer: {
        flex: 1,
        backgroundColor: '#F8F4E6',
        paddingHorizontal: 20,
        paddingTop: 50,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalCloseButton: {
        padding: 5,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
        textAlign: 'center',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ddd',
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
        color: '#333',
    },
    clearSearchButton: {
        padding: 5,
    },
    modalContent: {
        paddingBottom: 20,
    },
    modalOptionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 15,
        paddingHorizontal: 15,
        backgroundColor: '#fff',
        borderRadius: 10,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#eee',
    },
    modalOptionText: {
        fontSize: 16,
        color: '#333',
        flex: 1,
    },
    noResultsContainer: {
        padding: 30,
        alignItems: 'center',
    },
    noResultsText: {
        fontSize: 16,
        color: '#999',
        marginTop: 10,
    },
    modalDoneButton: {
        marginTop: 20,
        marginBottom: 30,
    },
});

export default ProfessionalInfoScreen;