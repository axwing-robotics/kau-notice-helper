/* 로컬 영어 검색. 공지 제목에서 뽑은 한영 어휘에 대학 행정 표현을 더한다. 질문을 외부 번역 API로 보내지 않는다. */
(function(root) {
  'use strict';
  const terms = {
    'leave of absence':'휴학', 'temporary leave':'휴학','academic leave':'휴학','take a leave of absence':'휴학','take leave of absence':'휴학','request a leave of absence':'휴학신청','apply for a leave of absence':'휴학신청','return from a leave of absence':'복학','return from leave of absence':'복학','take a leave':'휴학','take leave':'휴학','take a semester off':'휴학','military leave':'군휴학','military service':'군입대','return from leave':'복학','return to school':'복학','return to studies':'복학','reinstatement':'복학','resumption of studies':'복학','readmission':'재입학','re admission':'재입학',
    'course registration':'수강신청','register for':'신청','sign up for':'신청','course':'수강','courses':'수강','national work study scholarship':'국가근로 장학금','national scholarship program':'국가장학금','student loan interest':'학자금 대출이자','interest on student loans':'학자금 대출이자','class registration':'수강신청','course enrollment':'수강신청','register for classes':'수강신청','register for courses':'수강신청','sign up for classes':'수강신청','add drop':'수강정정','withdrawal from a course':'수강철회','drop a course':'수강철회','course withdrawal':'수강철회','course evaluation':'강의평가','double major':'복수전공','second major':'복수전공','minor':'부전공','change majors':'전과','changing majors':'전과','credit exchange':'학점교류','credit transfer':'학점교류','cross registration':'학점교류','transfer student':'편입생','international student':'외국인 유학생','exchange student':'교환학생','student exchange':'교환학생','study abroad':'해외 연수','dorm':'생활관','dormitory':'생활관','residence hall':'생활관','housing':'생활관','roommate':'룸메이트','library':'학술정보관','parking':'주차','opening hours':'운영시간','business hours':'운영시간',
    'merit scholarship':'성적우수 장학금','national work study':'국가근로','work study':'근로장학','student work':'근로학생','national student aid':'국가장학금','national scholarship':'국가장학금','state scholarship':'국가장학금','government scholarship':'국가장학금','student loan':'학자금대출','tuition loan':'학자금대출','loan interest':'대출이자','interest subsidy':'이자지원','interest support':'이자지원','financial aid':'장학금','scholarship':'장학금','tuition':'등록금','tuition payment':'등록금 납부','tuition fees':'등록금','pay tuition':'등록금 납부','pay my tuition':'등록금 납부','payment':'납부','installment':'분할납부','refund':'환불','living expenses':'생활비','grant':'장학금','foundation':'재단','on campus':'교내','off campus':'교외','half price':'반값','student aid foundation':'장학재단','tuition support':'등록금 지원',
    'commencement':'학위수여식','graduation ceremony':'학위수여식','graduation':'졸업','early graduation':'조기졸업','career fair':'취업박람회','job fair':'취업박람회','fair':'박람회','competition':'경진대회','contest':'공모전','challenge':'챌린지','hackathon':'해커톤','internship':'인턴십','volunteer':'봉사','workshop':'워크숍','seminar':'세미나','special lecture':'특강','lecture':'특강','festival':'축제','event':'행사','orientation':'오리엔테이션','first year':'신입생','freshman':'신입생','freshmen':'신입생','undergraduate':'학부','graduate school':'대학원','entrepreneurship':'창업','startup':'창업','start up':'창업','aviation':'항공','aerospace':'항공우주','technology':'기술','drone':'드론','artificial intelligence':'AI','software':'소프트웨어','engineering':'공학','language':'어학','english':'영어','korean language':'한국어','safety':'안전','training':'교육','support':'지원','award':'시상','short film':'단편영화','video':'영상','photo':'사진','recruiting':'모집','recruitment':'모집','mentoring':'멘토링','camp':'캠프','program':'프로그램','survey':'설문조사','research':'연구','mileage':'마일리지','student id card':'학생증','academic calendar':'학사일정','academic notice':'학사공지','general notice':'일반공지',
    'first semester':'1학기','second semester':'2학기','spring':'1학기','fall':'2학기','autumn':'2학기','summer session':'하계 계절학기','winter session':'동계 계절학기','summer school':'하계 계절학기','winter school':'동계 계절학기','summer':'하계','winter':'동계','first half':'상반기','second half':'하반기','first round':'1차','second round':'2차','third round':'3차','round one':'1차','round two':'2차','round 1':'1차','round 2':'2차',
    'this year':'올해','last year':'작년','next year':'내년','this week':'이번 주','next week':'다음 주','this month':'이번 달','next month':'다음 달','today':'오늘','tomorrow':'내일','latest':'최근 올라온','recent':'최근 올라온','due soon':'마감 임박','still open':'지금 신청 가능','open now':'지금 신청 가능','currently open':'지금 신청 가능','can i still apply':'지금 신청 가능','open for applications':'지금 신청 가능','applications open now':'지금 신청 가능',
    'who can apply':'신청 자격','who is eligible':'신청 자격','how much':'금액','documents':'제출서류','document':'서류','requirements':'요건','requirement':'요건','eligible':'자격','eligibility':'자격','application period':'신청기간','application deadline':'신청 마감','apply':'신청','application':'신청','sign up':'신청','register':'신청','registration':'등록','deadline':'마감','due':'마감','close':'마감','when':'언제','how':'방법','where':'어디서','contact':'문의','location':'장소','venue':'장소','schedule':'일정','cost':'비용','results':'결과','result':'결과','submit':'제출','prize':'상금','benefits':'혜택','benefit':'혜택','required':'필요','selection':'선발','canceled':'취소','cancellation':'취소','extension':'연장','extended':'연장'
  };
  const labels={
 "학점교류": [
  "credit exchange",
  "cross registration",
  "interuniversity credit exchange",
  "cross enrollment"
 ],
 "수강안내": [
  "course registration guide",
  "course enrollment instructions",
  "course information"
 ],
 "계절학기": [
  "summer session",
  "winter session",
  "seasonal semester",
  "intersession"
 ],
 "하계": [
  "summertime"
 ],
 "동계": [
  "winter term"
 ],
 "공모전": [
  "contest",
  "competition",
  "call for entries"
 ],
 "특강": [
  "special lecture",
  "guest lecture",
  "guest talk",
  "lecture series"
 ],
 "학자금": [
  "student aid",
  "financial aid",
  "education funding",
  "college expenses"
 ],
 "신입생": [
  "freshman",
  "freshmen",
  "new students",
  "first year students"
 ],
 "신청안내": [
  "application guide",
  "how to apply",
  "application instructions"
 ],
 "국가장학금": [
  "national scholarship",
  "national grant",
  "government scholarship",
  "korea national scholarship"
 ],
 "수강신청": [
  "course registration",
  "class registration",
  "course enrollment",
  "sign up for classes"
 ],
 "상반기": [
  "first half",
  "first half of the year"
 ],
 "항공": [
  "aviation",
  "aeronautics",
  "air transport"
 ],
 "차세대통신": [
  "next generation communications",
  "next gen telecommunications",
  "next generation wireless"
 ],
 "명단": [
  "roster",
  "name list",
  "list of participants"
 ],
 "교수학습센터": [
  "center for teaching and learning",
  "teaching and learning center",
  "ctl"
 ],
 "하반기": [
  "second half",
  "second half of the year"
 ],
 "교과목": [
  "course",
  "subject"
 ],
 "멘토": [
  "mentor",
  "peer mentor"
 ],
 "경진대회": [
  "competition",
  "contest",
  "challenge"
 ],
 "융합전공": [
  "interdisciplinary major",
  "convergence major",
  "integrated major"
 ],
 "아이디어": [
  "idea",
  "ideas",
  "concept"
 ],
 "수강": [
  "course enrollment",
  "taking classes",
  "attending lectures"
 ],
 "혁신융합대학사업단": [
  "convergence and open sharing system project team",
  "coss project group",
  "coss center"
 ],
 "복수전공": [
  "double major",
  "second major",
  "dual major"
 ],
 "부전공": [
  "minor",
  "academic minor",
  "minor program"
 ],
 "전기": [
  "spring admission",
  "first semester",
  "electricity",
  "electrical"
 ],
 "등록금": [
  "tuition",
  "tuition fees",
  "college tuition"
 ],
 "편입생": [
  "transfer student",
  "transfer students",
  "incoming transfers"
 ],
 "후기": [
  "fall admission",
  "second semester",
  "review",
  "testimonial"
 ],
 "국가근로": [
  "national work study",
  "government work study",
  "national student employment"
 ],
 "미래교육혁신원": [
  "institute for future education innovation",
  "future education innovation center"
 ],
 "교내": [
  "on campus",
  "campus wide",
  "internal"
 ],
 "참가팀": [
  "participating teams",
  "competing teams",
  "team entries"
 ],
 "생활관": [
  "dormitory",
  "dorm",
  "residence hall",
  "student housing"
 ],
 "폐강": [
  "course cancellation",
  "cancelled classes",
  "canceled courses",
  "class cancellation"
 ],
 "멘토링": [
  "mentoring",
  "mentorship",
  "peer mentoring"
 ],
 "하계방학": [
  "summer break",
  "summer vacation",
  "summer holidays"
 ],
 "지원사업": [
  "support program",
  "funding program",
  "grant program"
 ],
 "캠퍼스": [
  "campus",
  "university campus"
 ],
 "학자금대출": [
  "student loan",
  "student loans",
  "tuition loan",
  "education loan"
 ],
 "선발안내": [
  "selection guide",
  "selection information",
  "selection guidelines"
 ],
 "항공드론": [
  "aviation and drones",
  "aviation drones",
  "aerial drones"
 ],
 "경기도": [
  "gyeonggi",
  "gyeonggi do",
  "gyeonggi province"
 ],
 "비교과": [
  "extracurricular",
  "co curricular",
  "noncredit activities",
  "non curricular"
 ],
 "학생생활상담소": [
  "student counseling center",
  "student counselling center",
  "student life counseling center"
 ],
 "글로벌": [
  "global"
 ],
 "강좌": [
  "course",
  "lecture"
 ],
 "고양시": [
  "goyang",
  "goyang city",
  "goyang si"
 ],
 "상담": [
  "counseling",
  "counselling",
  "advising",
  "consultation"
 ],
 "경인지역": [
  "gyeongin region",
  "gyeongin area",
  "incheon and gyeonggi",
  "gyeonggi incheon area"
 ],
 "영어학력평가": [
  "english proficiency test",
  "english placement test",
  "english assessment",
  "english level test"
 ],
 "모의": [
  "mock",
  "practice",
  "simulated"
 ],
 "인하대": [
  "inha university",
  "inha",
  "inha univ"
 ],
 "항공대": [
  "korea aerospace university",
  "hanggongdae",
  "korea aviation university"
 ],
 "동계방학": [
  "winter break",
  "winter vacation",
  "winter holidays"
 ],
 "드론": [
  "drone",
  "drones",
  "uav",
  "unmanned aerial vehicle"
 ],
 "사회봉사": [
  "community service",
  "volunteer work",
  "social service"
 ],
 "성적": [
  "grades",
  "gpa",
  "academic record",
  "scores"
 ],
 "경영대학장배": [
  "business school deans cup",
  "college of business deans cup",
  "deans cup"
 ],
 "촬영": [
  "filming",
  "photo shoot",
  "photography",
  "video recording"
 ],
 "대출이자": [
  "loan interest",
  "interest on loans",
  "student loan interest"
 ],
 "이수": [
  "course completion",
  "completing requirements",
  "credit completion"
 ],
 "의료지원실": [
  "campus health center",
  "medical support office",
  "student health clinic",
  "health services"
 ],
 "삼성드림클래스": [
  "samsung dream class",
  "samsung dreamclass",
  "dream class"
 ],
 "한국장학재단": [
  "korea student aid foundation",
  "kosaf",
  "korean student aid foundation"
 ],
 "대출": [
  "loan",
  "loans",
  "borrowing"
 ],
 "마일리지": [
  "mileage",
  "reward points",
  "mileage points"
 ],
 "납부": [
  "payment",
  "fee payment",
  "paying tuition"
 ],
 "학군사관후보생": [
  "rotc cadet",
  "rotc cadets",
  "reserve officer candidate"
 ],
 "대학원": [
  "graduate school",
  "grad school",
  "graduate studies",
  "postgraduate school"
 ],
 "생활관생": [
  "dorm residents",
  "dormitory students",
  "residence hall residents"
 ],
 "모집안내": [
  "recruitment guide",
  "recruitment notice",
  "call for applicants"
 ],
 "방송": [
  "broadcast",
  "broadcasting",
  "on air"
 ],
 "모의주식투자대회": [
  "stock trading simulation contest",
  "virtual stock trading competition",
  "mock investment contest",
  "paper trading competition"
 ],
 "졸업대상자": [
  "graduation candidates",
  "prospective graduates",
  "students eligible for graduation"
 ],
 "신규장학생": [
  "new scholarship recipients",
  "new scholars",
  "first time scholarship recipients"
 ],
 "이수확인서": [
  "certificate of completion",
  "proof of completion",
  "course completion certificate"
 ],
 "서울과기대": [
  "seoultech",
  "seoul tech",
  "seoul national university of science and technology"
 ],
 "클리닉": [
  "clinic",
  "coaching clinic"
 ],
 "새내기성공센터": [
  "freshman success center",
  "first year student success center",
  "new student success center"
 ],
 "등록기간": [
  "registration period",
  "enrollment period",
  "tuition payment period"
 ],
 "사이버강좌": [
  "online course",
  "online class",
  "virtual lecture",
  "e learning course"
 ],
 "공모": [
  "call for entries",
  "call for proposals",
  "open competition",
  "open call"
 ],
 "기간연장": [
  "deadline extension",
  "extended deadline",
  "extension of application period"
 ],
 "설명회": [
  "information session",
  "info session",
  "briefing",
  "orientation session"
 ],
 "학군단": [
  "rotc",
  "reserve officers training corps",
  "rotc unit"
 ],
 "졸업": [
  "graduation",
  "graduating",
  "degree completion"
 ],
 "학생증": [
  "student id",
  "student id card",
  "campus card",
  "student card"
 ],
 "퀴즈대회": [
  "quiz contest",
  "quiz competition",
  "quiz bowl",
  "trivia contest"
 ],
 "청소년": [
  "youth",
  "teenagers",
  "adolescents"
 ],
 "현장실습": [
  "field training",
  "internship",
  "practicum",
  "work placement"
 ],
 "학기재수": [
  "semester retake",
  "repeating a semester",
  "semester repeat"
 ],
 "홍익대": [
  "hongik university",
  "hongik",
  "hongdae"
 ],
 "강의평가": [
  "course evaluation",
  "teaching evaluation",
  "class evaluations",
  "lecture feedback"
 ],
 "서울대": [
  "seoul national university",
  "snu",
  "seoul national"
 ],
 "프로젝트": [
  "project",
  "projects"
 ],
 "사물함": [
  "locker",
  "lockers",
  "storage locker"
 ],
 "청년": [
  "young adults",
  "youth",
  "young people"
 ],
 "숙명여대": [
  "sookmyung womens university",
  "sookmyung",
  "smwu",
  "sookmyung university"
 ],
 "파견": [
  "dispatch",
  "outbound exchange",
  "overseas placement"
 ],
 "자원봉사자": [
  "volunteer",
  "volunteers"
 ],
 "푸른등대": [
  "blue lighthouse",
  "pureun deungdae",
  "blue lighthouse scholarship"
 ],
 "수상자": [
  "winners",
  "award recipients",
  "awardees",
  "prize winners"
 ],
 "서포터즈": [
  "supporters",
  "student ambassadors",
  "student promoters"
 ],
 "학생활동": [
  "student activities",
  "campus activities",
  "student involvement"
 ],
 "재입학": [
  "readmission",
  "reentry",
  "re admission",
  "reenrollment"
 ],
 "기말시험": [
  "final exams",
  "final examination",
  "finals",
  "end of term exam"
 ],
 "헌혈": [
  "blood donation",
  "blood drive",
  "donate blood"
 ],
 "학위수여식": [
  "graduation ceremony",
  "commencement",
  "degree conferral ceremony",
  "convocation"
 ],
 "인턴십": [
  "internship",
  "internships",
  "work placement"
 ],
 "예방": [
  "prevention",
  "preventive measures"
 ],
 "차세대통신사업단": [
  "next generation communications project group",
  "next gen communications center",
  "next generation communications project team"
 ],
 "인권센터": [
  "human rights center",
  "human rights office"
 ],
 "캠프": [
  "camp",
  "training camp"
 ],
 "세미나": [
  "seminar",
  "seminars"
 ],
 "취소": [
  "cancellation",
  "cancel",
  "withdrawal"
 ],
 "재학생멘토": [
  "current student mentors",
  "peer mentors",
  "enrolled student mentors"
 ],
 "졸업인증제": [
  "graduation certification system",
  "graduation requirements",
  "graduation qualification system"
 ],
 "전국": [
  "nationwide",
  "national",
  "across korea"
 ],
 "홍보": [
  "promotion",
  "publicity",
  "public relations"
 ],
 "학습법": [
  "study skills",
  "study methods",
  "learning strategies",
  "study techniques"
 ],
 "프런티어": [
  "frontier",
  "frontiers"
 ],
 "복학": [
  "return to school",
  "return from leave",
  "resuming studies",
  "reinstatement"
 ],
 "국민대": [
  "kookmin university",
  "kookmin",
  "kmu"
 ],
 "이자": [
  "interest",
  "interest charges"
 ],
 "통영시": [
  "tongyeong",
  "tongyeong city",
  "tongyeong si"
 ],
 "이자지원": [
  "interest subsidy",
  "interest support",
  "loan interest assistance",
  "interest reimbursement"
 ],
 "주년": [
  "anniversary"
 ],
 "공군": [
  "air force",
  "republic of korea air force",
  "rokaf"
 ],
 "과목": [
  "subject",
  "course"
 ],
 "미통과자": [
  "students who did not pass",
  "students who failed",
  "unsuccessful candidates"
 ],
 "진로탐색": [
  "career exploration",
  "exploring careers",
  "career discovery"
 ],
 "졸업인증": [
  "graduation certification",
  "graduation qualification",
  "graduation clearance"
 ],
 "휴학": [
  "leave of absence",
  "academic leave",
  "taking a semester off",
  "study break"
 ],
 "전과": [
  "change of major",
  "changing majors",
  "department transfer",
  "switching majors"
 ],
 "은익장학금": [
  "eunik scholarship",
  "eun ik scholarship",
  "eunig scholarship",
  "silver wings scholarship"
 ],
 "새내기": [
  "freshmen",
  "freshman",
  "first year students",
  "new students"
 ],
 "생활비성": [
  "living expenses",
  "living allowance",
  "stipend"
 ],
 "스피치": [
  "speech",
  "public speaking",
  "speaking skills"
 ],
 "미국": [
  "united states",
  "usa",
  "america",
  "us"
 ],
 "대회": [
  "competition",
  "tournament",
  "contest"
 ],
 "모집공고": [
  "recruitment notice",
  "call for applications",
  "recruitment announcement",
  "open call"
 ],
 "디딤돌": [
  "didimdol",
  "stepping stone"
 ],
 "조기졸업": [
  "early graduation",
  "graduating early",
  "accelerated graduation"
 ],
 "성적경고자": [
  "students on academic probation",
  "students with academic warnings",
  "academic probation students"
 ],
 "코로나": [
  "covid",
  "covid 19",
  "coronavirus",
  "covid19"
 ],
 "학술정보관": [
  "university library",
  "academic information center",
  "campus library",
  "central library"
 ],
 "융합대학": [
  "college of convergence",
  "college of interdisciplinary studies",
  "convergence college"
 ],
 "정석항공과학고등학교": [
  "jungseok aviation science high school",
  "jeongseok aviation science high school",
  "jungseok aviation high school"
 ],
 "캠페인": [
  "campaign",
  "awareness campaign"
 ],
 "동아리": [
  "student club",
  "student clubs",
  "campus organizations",
  "student society"
 ],
 "해외봉사단": [
  "overseas volunteer team",
  "international volunteer corps",
  "volunteers abroad"
 ],
 "예방교육": [
  "prevention education",
  "prevention training",
  "awareness training"
 ],
 "해외": [
  "overseas",
  "abroad"
 ],
 "개교": [
  "university founding",
  "school opening",
  "founding of the university"
 ],
 "마이크로디그리": [
  "microdegree",
  "micro degree",
  "microcredential",
  "micro credential"
 ],
 "아카데미": [
  "academy",
  "training academy"
 ],
 "한국해양대": [
  "korea maritime and ocean university",
  "korea maritime university",
  "kmou",
  "national korea maritime and ocean university"
 ],
 "부트캠프": [
  "bootcamp",
  "boot camp",
  "intensive training"
 ],
 "방학": [
  "vacation",
  "school break",
  "semester break",
  "holidays"
 ],
 "오리엔테이션": [
  "orientation",
  "welcome session",
  "induction",
  "ot"
 ],
 "합격자": [
  "successful applicants",
  "admitted students",
  "accepted applicants",
  "successful candidates"
 ],
 "해외연구실습": [
  "overseas research internship",
  "research placement abroad",
  "international research practicum",
  "research training abroad"
 ],
 "입사": [
  "dorm move in",
  "dormitory admission",
  "moving in",
  "joining a company"
 ],
 "무료": [
  "free",
  "free of charge",
  "no fee",
  "complimentary"
 ],
 "영상": [
  "video",
  "videos",
  "footage"
 ],
 "신고": [
  "report",
  "reporting",
  "filing a report"
 ],
 "공과대학": [
  "college of engineering",
  "engineering school",
  "school of engineering"
 ],
 "명지대": [
  "myongji university",
  "myongji",
  "mju"
 ],
 "어학연수": [
  "language training",
  "language study abroad",
  "language immersion",
  "language program"
 ],
 "멘티": [
  "mentee",
  "mentees"
 ],
 "봉사단": [
  "volunteer group",
  "volunteer corps",
  "volunteer team"
 ],
 "한진": [
  "hanjin",
  "hanjin group"
 ],
 "교직원": [
  "faculty and staff",
  "university staff",
  "school employees"
 ],
 "생활과학교실": [
  "everyday science classroom",
  "everyday science classes",
  "community science classes"
 ],
 "집중근로": [
  "intensive work study",
  "vacation work study",
  "intensive student employment"
 ],
 "성신여대": [
  "sungshin womens university",
  "sungshin",
  "sungshin university"
 ],
 "연세대": [
  "yonsei university",
  "yonsei"
 ],
 "탐방": [
  "study tour",
  "site visit",
  "field trip"
 ],
 "유튜브": [
  "youtube",
  "you tube"
 ],
 "모둠활동": [
  "group activities",
  "team activities",
  "group work"
 ],
 "초과학기": [
  "extra semester",
  "additional semester",
  "extended semester",
  "excess semesters"
 ],
 "학점교류생용": [
  "for credit exchange students",
  "for cross registered students",
  "for visiting students"
 ],
 "수강지도": [
  "course advising",
  "course selection guidance",
  "academic advising"
 ],
 "스피치클리닉": [
  "speech clinic",
  "public speaking clinic",
  "speech coaching"
 ],
 "인하대학교": [
  "inha university",
  "inha",
  "inha univ"
 ],
 "디지털": [
  "digital"
 ],
 "학습공동체": [
  "learning community",
  "learning communities",
  "study group",
  "peer learning group"
 ],
 "교환": [
  "exchange",
  "student exchange"
 ],
 "지급": [
  "disbursement",
  "payment",
  "payout"
 ],
 "선발결과": [
  "selection results",
  "successful applicants",
  "selection announcement",
  "list of selected students"
 ],
 "수강료": [
  "course fee",
  "class fees",
  "tuition fee",
  "course tuition"
 ],
 "만족도": [
  "satisfaction",
  "satisfaction rating",
  "satisfaction level"
 ],
 "고양": [
  "goyang",
  "goyang city"
 ],
 "식당": [
  "cafeteria",
  "dining hall",
  "restaurant",
  "canteen"
 ],
 "추가모집": [
  "additional recruitment",
  "second round recruitment",
  "additional openings",
  "late applications"
 ],
 "첨단산업": [
  "high tech industries",
  "advanced industries",
  "cutting edge industries"
 ],
 "인재양성": [
  "talent development",
  "workforce training",
  "talent cultivation"
 ],
 "대학혁신지원사업": [
  "university innovation support project",
  "university innovation support program",
  "university innovation grant"
 ],
 "분할징수": [
  "installment payments",
  "tuition installments",
  "payment in installments",
  "installment plan"
 ],
 "수업": [
  "lessons",
  "instruction"
 ],
 "화전중앙교회": [
  "hwajeon central church",
  "hwajeon jungang church",
  "hwajeon joongang church"
 ],
 "인증제": [
  "certification system",
  "certification program",
  "accreditation system"
 ],
 "영어회화": [
  "english conversation",
  "conversational english",
  "spoken english",
  "english speaking"
 ],
 "성적확인": [
  "grade check",
  "check grades",
  "view grades",
  "grade review"
 ],
 "중국": [
  "china",
  "mainland china"
 ],
 "학위복": [
  "graduation gown",
  "academic regalia",
  "cap and gown",
  "graduation robes"
 ],
 "대한민국": [
  "south korea",
  "republic of korea",
  "rok"
 ],
 "현장실습학기제": [
  "internship semester",
  "field training semester",
  "cooperative education program",
  "co op semester"
 ],
 "선발공고": [
  "selection notice",
  "selection announcement",
  "call for candidates"
 ],
 "경기도고양교육지원청": [
  "goyang office of education",
  "gyeonggi goyang office of education",
  "goyang education support office"
 ],
 "추천": [
  "recommendation",
  "nomination",
  "referral"
 ],
 "수시": [
  "early admission",
  "rolling admissions",
  "early admissions"
 ],
 "졸업예정자": [
  "prospective graduates",
  "graduating students",
  "expected graduates",
  "graduating seniors"
 ],
 "대학생강사": [
  "college student instructors",
  "university student teachers",
  "student tutors"
 ],
 "챌린지": [
  "challenge",
  "challenge event"
 ],
 "대여": [
  "rental",
  "rentals",
  "lending",
  "borrowing"
 ],
 "수강지도상담": [
  "course advising session",
  "academic advising appointment",
  "course registration counseling"
 ],
 "공사안내": [
  "construction notice",
  "construction work announcement",
  "renovation notice"
 ],
 "국가장학": [
  "national scholarship",
  "government scholarship",
  "national student grant"
 ],
 "설문조사": [
  "survey",
  "questionnaire",
  "poll"
 ],
 "강의시간표": [
  "class schedule",
  "course timetable",
  "lecture schedule",
  "course schedule"
 ],
 "월드프렌즈": [
  "world friends",
  "world friends korea",
  "wfk"
 ],
 "기말": [
  "finals",
  "end of semester",
  "end of term"
 ],
 "수기": [
  "personal essay",
  "personal account",
  "experience essay",
  "student story"
 ],
 "한성대": [
  "hansung university",
  "hansung",
  "hansung univ"
 ],
 "미수강자": [
  "students not enrolled",
  "unregistered students",
  "students who have not taken the course"
 ],
 "가구원": [
  "household members",
  "family members"
 ],
 "소속대학": [
  "home university",
  "home institution",
  "affiliated college",
  "home college"
 ],
 "관생": [
  "dorm residents",
  "residence hall students",
  "dormitory residents"
 ],
 "앨범": [
  "album",
  "yearbook",
  "photo album"
 ],
 "청년봉사단": [
  "youth volunteer corps",
  "young volunteer group",
  "youth volunteer team"
 ],
 "이벤트": [
  "event",
  "giveaway",
  "special event"
 ],
 "보강기간": [
  "makeup class period",
  "make up week",
  "makeup classes",
  "make up class period"
 ],
 "진학": [
  "further studies",
  "continuing education",
  "entering university",
  "pursuing higher education"
 ],
 "학기초과자": [
  "students in extra semesters",
  "students beyond the standard study period",
  "students with extended enrollment"
 ],
 "집단상담": [
  "group counseling",
  "group counselling",
  "group therapy"
 ],
 "환불": [
  "refund",
  "refunds",
  "reimbursement"
 ],
 "숙명여자대학교": [
  "sookmyung womens university",
  "sookmyung",
  "smwu",
  "sookmyung university"
 ],
 "융합": [
  "convergence",
  "interdisciplinary",
  "integration"
 ],
 "인공지능": [
  "artificial intelligence",
  "ai"
 ],
 "본인부담": [
  "out of pocket",
  "self funded",
  "personal expense",
  "student contribution"
 ],
 "예비군훈련": [
  "reserve forces training",
  "reservist training",
  "military reserve training"
 ],
 "미복학": [
  "failure to return from leave",
  "not returning to school",
  "failure to resume studies"
 ],
 "미등록": [
  "unregistered",
  "failure to register",
  "nonpayment of tuition",
  "not enrolled"
 ],
 "인천인재평생교육진흥원": [
  "incheon institute for talent and lifelong education",
  "incheon talent and lifelong education promotion institute",
  "incheon lifelong education institute"
 ],
 "성폭력": [
  "sexual violence",
  "sexual assault",
  "sexual abuse"
 ],
 "수강생": [
  "enrolled students",
  "course participants",
  "students taking the course"
 ],
 "교양": [
  "general education",
  "liberal arts",
  "general studies",
  "core curriculum"
 ],
 "기업탐방": [
  "company visit",
  "industry tour",
  "corporate tour",
  "company tour"
 ],
 "수요조사": [
  "demand survey",
  "needs assessment",
  "interest survey",
  "needs survey"
 ],
 "버디": [
  "buddy",
  "student buddy",
  "buddy program",
  "peer buddy"
 ],
 "제출안내": [
  "submission guidelines",
  "submission instructions",
  "how to submit"
 ],
 "타교생": [
  "students from other universities",
  "visiting students",
  "external students"
 ],
 "농촌출신대학생": [
  "college students from rural areas",
  "rural university students",
  "students from farming communities"
 ],
 "강사": [
  "instructor",
  "lecturer",
  "teacher"
 ],
 "일반대학원": [
  "graduate school",
  "general graduate school",
  "school of graduate studies"
 ],
 "등록": [
  "registration",
  "enrollment",
  "tuition payment",
  "enrolment"
 ],
 "국가근로장학": [
  "national work study scholarship",
  "government work study",
  "national work study program"
 ],
 "폐강예상": [
  "anticipated course cancellations",
  "courses at risk of cancellation",
  "expected class cancellations"
 ],
 "전형": [
  "admissions process",
  "admission track",
  "selection process",
  "screening"
 ],
 "개정": [
  "revision",
  "amendment",
  "revised regulations"
 ],
 "졸업준비비": [
  "graduation fees",
  "graduation preparation fee",
  "graduation expenses"
 ],
 "추가선발": [
  "additional selection",
  "second round selection",
  "additional recipients"
 ],
 "대학생멘토": [
  "college student mentor",
  "university student mentors",
  "student mentors"
 ],
 "현직자": [
  "industry professionals",
  "current employees",
  "working professionals",
  "practitioners"
 ],
 "겨울": [
  "winter season"
 ],
 "서류": [
  "documents",
  "paperwork",
  "supporting documents"
 ],
 "울산과학대": [
  "ulsan college",
  "ulsan college of science",
  "ulsan college of science and technology"
 ],
 "점검": [
  "inspection",
  "maintenance",
  "system check"
 ],
 "지원대상자": [
  "eligible applicants",
  "eligible students",
  "eligible recipients",
  "beneficiaries"
 ],
 "강의": [
  "lecture",
  "lectures",
  "course"
 ],
 "교육과정": [
  "curriculum",
  "training program",
  "course of study",
  "educational program"
 ],
 "모니터링단": [
  "monitoring team",
  "student monitoring group",
  "review panel"
 ],
 "일상기술": [
  "everyday skills",
  "life skills",
  "daily living skills"
 ],
 "커리어온": [
  "career on",
  "careeron"
 ],
 "변경기간": [
  "change period",
  "adjustment period",
  "add drop period"
 ],
 "홍보대사": [
  "ambassador",
  "student ambassador",
  "campus ambassador",
  "promotional ambassador"
 ],
 "장학사업": [
  "scholarship program",
  "scholarship fund",
  "student aid program"
 ],
 "종합정보시스템": [
  "integrated information system",
  "student information system",
  "university portal",
  "campus portal"
 ],
 "교양교과제안전": [
  "general education course proposal contest",
  "liberal arts course idea competition",
  "general education course design contest"
 ],
 "입상자": [
  "prize winners",
  "award winners",
  "winners"
 ],
 "전공": [
  "major",
  "field of study",
  "academic major",
  "specialization"
 ],
 "연구등록": [
  "research registration",
  "research enrollment",
  "research student registration"
 ],
 "경영대학": [
  "college of business",
  "business school",
  "college of business administration",
  "school of business"
 ],
 "선발계획": [
  "selection plan",
  "selection schedule",
  "recruitment plan"
 ],
 "졸업확정자": [
  "confirmed graduates",
  "students cleared for graduation",
  "students approved for graduation"
 ],
 "조종융합전공": [
  "interdisciplinary pilot training major",
  "flight operations convergence major",
  "pilot training convergence major"
 ],
 "학부생": [
  "undergraduate",
  "undergraduate students",
  "undergrads"
 ],
 "소방시설": [
  "fire safety facilities",
  "fire protection equipment",
  "fire safety equipment"
 ],
 "강화군": [
  "ganghwa",
  "ganghwa county",
  "ganghwa gun"
 ],
 "자원봉사": [
  "volunteering",
  "volunteer work",
  "community service"
 ],
 "고속도로": [
  "highway",
  "expressway",
  "freeway"
 ],
 "자녀": [
  "children",
  "dependents",
  "sons and daughters"
 ],
 "모니터링": [
  "monitoring",
  "monitoring activities"
 ],
 "서울과학기술대학교": [
  "seoul national university of science and technology",
  "seoultech",
  "seoul tech"
 ],
 "대학일자리센터": [
  "university career center",
  "campus job center",
  "career services center",
  "university employment center"
 ],
 "영어": [
  "english",
  "english language"
 ],
 "장애인식개선": [
  "disability awareness",
  "disability awareness training",
  "disability inclusion"
 ],
 "리빙랩": [
  "living lab",
  "living laboratory"
 ],
 "한국지도자육성장학재단": [
  "korea leaders scholarship foundation",
  "korea leadership scholarship foundation",
  "korea scholarship foundation for future leaders"
 ],
 "중간": [
  "midterm",
  "midterms",
  "mid semester"
 ],
 "어학연수생": [
  "language students",
  "language trainees",
  "language program participants"
 ],
 "선정결과": [
  "selection results",
  "list of recipients",
  "selected applicants"
 ],
 "박람회": [
  "fair",
  "expo",
  "exhibition"
 ],
 "점프업": [
  "jump up",
  "jumpup"
 ],
 "신입부원": [
  "new members",
  "new recruits",
  "new club members"
 ],
 "주거안정장학금": [
  "housing stability scholarship",
  "housing support scholarship",
  "housing grant",
  "student housing subsidy"
 ],
 "파견학생": [
  "outbound students",
  "outgoing exchange students",
  "students sent abroad",
  "outbound exchange students"
 ],
 "첨단분야": [
  "advanced fields",
  "high tech fields",
  "emerging technologies"
 ],
 "채용설명회": [
  "recruitment information session",
  "recruiting event",
  "company information session",
  "recruitment briefing"
 ],
 "창업보육센터": [
  "business incubation center",
  "startup incubator",
  "business incubator",
  "startup incubation center"
 ],
 "영상공모전": [
  "video contest",
  "video competition",
  "short film contest"
 ],
 "학생회관": [
  "student union building",
  "student center",
  "student hall",
  "student union"
 ],
 "열람실": [
  "reading room",
  "study room",
  "study hall",
  "library reading room"
 ],
 "학자금융자": [
  "student loan",
  "education loan",
  "tuition loan",
  "student financing"
 ],
 "특별장학생": [
  "special scholarship recipient",
  "special scholarship students",
  "special scholarship awardees"
 ],
 "기부장학금": [
  "donor funded scholarship",
  "donated scholarship",
  "donor scholarship",
  "endowed scholarship"
 ],
 "한미": [
  "korea us",
  "us korea",
  "korean american",
  "korea usa"
 ],
 "항공서비스융합전공": [
  "aviation service convergence major",
  "interdisciplinary aviation service major",
  "airline service interdisciplinary major"
 ],
 "포트폴리오": [
  "portfolio",
  "student portfolio",
  "work portfolio"
 ],
 "신청변경": [
  "application changes",
  "modify application",
  "change registration"
 ],
 "환경개선": [
  "environmental improvement",
  "facility improvements",
  "campus improvements"
 ],
 "신청방법": [
  "how to apply",
  "application process",
  "application instructions",
  "application procedure"
 ],
 "행정서비스": [
  "administrative services",
  "administration services",
  "administrative support"
 ],
 "서울희망": [
  "seoul hope",
  "seoul hope scholarship",
  "seoul huimang"
 ],
 "졸업자": [
  "graduates",
  "alumni",
  "degree holders"
 ],
 "건강증진": [
  "health promotion",
  "wellness",
  "health improvement"
 ],
 "국가근로장학금": [
  "national work study scholarship",
  "national work study grant",
  "government work study scholarship",
  "work study financial aid"
 ],
 "익산시": [
  "iksan",
  "iksan city",
  "iksan si"
 ],
 "아침밥": [
  "breakfast",
  "morning meal",
  "student breakfast"
 ],
 "이수신청": [
  "application for course completion",
  "program enrollment application",
  "apply to complete a program"
 ],
 "도서관": [
  "library",
  "university library",
  "campus library"
 ],
 "고용서비스": [
  "employment services",
  "job placement services",
  "career services"
 ],
 "학번": [
  "student number",
  "student id number",
  "student id",
  "entry year"
 ],
 "재단법인": [
  "incorporated foundation",
  "nonprofit foundation"
 ],
 "고양드론앵커센터": [
  "goyang drone anchor center",
  "goyang drone center",
  "goyang drone hub"
 ],
 "교양과목": [
  "general education course",
  "liberal arts course",
  "general education classes",
  "gen ed course"
 ],
 "졸업사정대상자": [
  "students subject to graduation review",
  "graduation audit candidates",
  "students up for degree audit"
 ],
 "발권": [
  "ticket issuance",
  "ticketing",
  "issuing tickets"
 ],
 "저소득": [
  "low income",
  "financially disadvantaged",
  "economically disadvantaged"
 ],
 "장애학생": [
  "students with disabilities",
  "disabled students",
  "students with a disability"
 ],
 "재공고": [
  "reannouncement",
  "reposted notice",
  "second notice",
  "reopened applications"
 ],
 "경연대회": [
  "contest",
  "competition",
  "performance competition"
 ],
 "토론대회": [
  "debate competition",
  "debate tournament",
  "debating contest"
 ],
 "기한": [
  "due date",
  "time limit"
 ],
 "무이자": [
  "interest free",
  "zero interest",
  "no interest"
 ],
 "농림축산식품부": [
  "ministry of agriculture food and rural affairs",
  "mafra",
  "korean ministry of agriculture"
 ],
 "대출자": [
  "borrower",
  "loan recipients",
  "student loan borrowers"
 ],
 "학칙": [
  "university regulations",
  "academic regulations",
  "school rules",
  "university bylaws"
 ],
 "방문학생": [
  "visiting student",
  "visiting students",
  "non degree visiting student"
 ],
 "튜터링": [
  "tutoring",
  "peer tutoring",
  "academic tutoring"
 ],
 "아산나래": [
  "asan narae",
  "asan narae scholarship",
  "asannarae"
 ],
 "계절수업": [
  "summer classes",
  "winter classes",
  "intersession courses",
  "seasonal courses"
 ],
 "혁신융합대학": [
  "convergence and open sharing system",
  "coss",
  "innovation and convergence university",
  "convergence university"
 ],
 "매입임대": [
  "public rental housing",
  "purchased rental housing",
  "public purchase rental housing"
 ],
 "기업분석": [
  "company analysis",
  "corporate analysis",
  "company research"
 ],
 "사이버교육": [
  "online education",
  "e learning",
  "online training",
  "virtual learning"
 ],
 "응시료": [
  "exam fee",
  "test fee",
  "examination fee",
  "test registration fee"
 ],
 "숭실대": [
  "soongsil university",
  "soongsil",
  "ssu"
 ],
 "미래자동차": [
  "future vehicles",
  "future mobility",
  "next generation vehicles",
  "future cars"
 ],
 "서울시립대": [
  "university of seoul",
  "uos",
  "seoul city university"
 ],
 "예선": [
  "preliminary round",
  "qualifying round",
  "preliminaries",
  "qualifiers"
 ],
 "졸업사정": [
  "graduation audit",
  "degree audit",
  "graduation review",
  "graduation eligibility review"
 ],
 "미래기술": [
  "future technology",
  "emerging technologies",
  "next generation technology"
 ],
 "진로취업": [
  "career and employment",
  "career planning and job search",
  "career services"
 ],
 "취업특강": [
  "career lecture",
  "job search seminar",
  "employment workshop",
  "career talk"
 ],
 "크리에이터": [
  "creator",
  "content creator",
  "digital creator"
 ],
 "매뉴얼": [
  "manual",
  "user guide",
  "handbook",
  "instructions"
 ],
 "교내장학금": [
  "university scholarship",
  "institutional scholarship",
  "campus scholarship",
  "internal scholarship"
 ],
 "고졸": [
  "high school graduate",
  "high school diploma",
  "high school graduates"
 ],
 "군산시": [
  "gunsan",
  "gunsan city",
  "gunsan si",
  "kunsan"
 ],
 "청년교류": [
  "youth exchange",
  "youth exchange program",
  "young adult exchange"
 ],
 "서울영커리언스": [
  "seoul young careerians",
  "seoul young careers",
  "seoul young career"
 ],
 "교과과정": [
  "curriculum",
  "course curriculum",
  "course of study",
  "academic curriculum"
 ],
 "선착순": [
  "first come first served",
  "first come first serve",
  "in order of registration"
 ],
 "입학식": [
  "entrance ceremony",
  "matriculation ceremony",
  "welcome ceremony"
 ],
 "운동장": [
  "sports field",
  "athletic field",
  "playing field",
  "school grounds"
 ],
 "전남대": [
  "chonnam national university",
  "chonnam",
  "cnu",
  "jeonnam national university"
 ],
 "사전신청": [
  "preregistration",
  "pre registration",
  "advance registration",
  "sign up in advance"
 ],
 "자기소개": [
  "self introduction",
  "personal introduction",
  "introduce yourself"
 ],
 "교내신청": [
  "internal application",
  "on campus application",
  "university application process"
 ],
 "한국항공대": [
  "korea aerospace university",
  "hanguk hanggongdae",
  "korea aviation university"
 ],
 "교수법": [
  "teaching methods",
  "teaching strategies",
  "pedagogy",
  "teaching techniques"
 ],
 "명사초청": [
  "distinguished guest speaker",
  "invited speaker",
  "guest speaker series"
 ],
 "교직과정": [
  "teacher training program",
  "teacher certification program",
  "teacher education courses"
 ],
 "참관자": [
  "observer",
  "spectator",
  "visitor",
  "audience member"
 ],
 "컨퍼런스": [
  "conference",
  "convention",
  "academic conference"
 ],
 "학습공모전": [
  "study skills contest",
  "learning contest",
  "learning strategies competition"
 ],
 "취업": [
  "employment",
  "job search",
  "getting a job",
  "career placement"
 ],
 "논산시장학회": [
  "nonsan city scholarship foundation",
  "nonsan scholarship association",
  "nonsan scholarship foundation"
 ],
 "휴무": [
  "closure",
  "closed",
  "day off",
  "office closure"
 ],
 "포럼": [
  "forum",
  "discussion forum"
 ],
 "여름": [
  "summer season"
 ],
 "삼성전자": [
  "samsung electronics",
  "samsung"
 ],
 "기자단": [
  "reporters",
  "press corps",
  "student reporters",
  "correspondents"
 ],
 "졸업대상": [
  "graduation eligibility",
  "graduation candidates",
  "eligible for graduation"
 ],
 "기말고사": [
  "final exam",
  "final exams",
  "finals",
  "final examination"
 ],
 "대학생활": [
  "college life",
  "university life",
  "campus life",
  "student life"
 ],
 "숙대": [
  "sookmyung womens university",
  "sookmyung",
  "smwu",
  "sookdae"
 ],
 "대학생청소년교육지원사업": [
  "college student youth education support program",
  "university student mentoring program for youth",
  "kosaf youth mentoring program",
  "college student tutoring program for youth"
 ],
 "성보장학회": [
  "seongbo scholarship foundation",
  "sungbo scholarship foundation",
  "seongbo scholarship association"
 ],
 "추가신청": [
  "additional applications",
  "late registration",
  "additional registration",
  "late application"
 ],
 "경영융합학부": [
  "school of business convergence",
  "division of business convergence",
  "school of interdisciplinary business studies"
 ],
 "주중주말교실": [
  "weekday and weekend classes",
  "weekday and weekend program"
 ],
 "수혜자": [
  "recipients",
  "beneficiaries",
  "aid recipients"
 ],
 "이중지원": [
  "duplicate financial aid",
  "double funding",
  "overlapping aid",
  "duplicate support"
 ],
 "근로학생": [
  "work study student",
  "student worker",
  "working student",
  "student employee"
 ],
 "예비입주자": [
  "prospective tenants",
  "waitlisted tenants",
  "reserve tenants",
  "housing waitlist applicants"
 ],
 "공인어학능력시험": [
  "official language proficiency test",
  "recognized language exam",
  "standardized language proficiency exam"
 ],
 "일본": [
  "japan"
 ],
 "산동대학교": [
  "shandong university",
  "sdu",
  "shandong univ"
 ],
 "어깨동무멘토링": [
  "eokkaedongmu mentoring",
  "shoulder to shoulder mentoring",
  "eokkae dongmu mentoring"
 ],
 "서울": [
  "seoul",
  "seoul city",
  "seoul metropolitan city"
 ],
 "연구등록생": [
  "registered research student",
  "research students",
  "students registered for research"
 ],
 "포항시장학회": [
  "pohang city scholarship foundation",
  "pohang scholarship foundation",
  "pohang scholarship association"
 ],
 "공공데이터": [
  "public data",
  "open government data",
  "open data",
  "government data"
 ],
 "후학습자": [
  "adult learners",
  "returning learners",
  "working learners",
  "post employment learners"
 ],
 "교육생": [
  "trainees",
  "training participants",
  "course participants"
 ],
 "예비군대원": [
  "reservists",
  "military reservists",
  "reserve forces members"
 ],
 "정읍시민장학재단": [
  "jeongeup citizens scholarship foundation",
  "jeongeup civic scholarship foundation",
  "jeongeup scholarship foundation"
 ],
 "경기": [
  "gyeonggi",
  "gyeonggi province",
  "match",
  "game"
 ],
 "우수학생": [
  "outstanding students",
  "high achieving students",
  "top students",
  "honor students"
 ],
 "생활법률특강": [
  "everyday law lecture",
  "practical law seminar",
  "legal literacy workshop"
 ],
 "경기청년": [
  "gyeonggi youth",
  "young adults in gyeonggi",
  "gyeonggi young adults"
 ],
 "올림피아드": [
  "olympiad",
  "academic olympiad"
 ],
 "홍보단": [
  "promotion team",
  "public relations team",
  "student ambassadors",
  "promotional team"
 ],
 "진로": [
  "career",
  "career path",
  "career planning",
  "career options"
 ],
 "교통사고": [
  "traffic accident",
  "road accident",
  "car accident",
  "traffic collision"
 ],
 "공사": [
  "construction",
  "construction work",
  "renovation",
  "public corporation"
 ],
 "정시": [
  "regular admission",
  "regular admissions",
  "regular decision"
 ],
 "사전교육자료": [
  "pre training materials",
  "orientation materials",
  "preliminary training resources"
 ],
 "춘천시민장학복지재단": [
  "chuncheon citizens scholarship and welfare foundation",
  "chuncheon scholarship and welfare foundation",
  "chuncheon civic scholarship foundation"
 ],
 "학생예비군": [
  "student reservists",
  "student reserve forces",
  "university reservists"
 ],
 "시간표": [
  "timetable",
  "class schedule",
  "course schedule"
 ],
 "인권성평등상담소": [
  "human rights and gender equality counseling center",
  "human rights and gender equity counseling office",
  "human rights and gender equality center"
 ],
 "학생기자단": [
  "student reporters",
  "student press corps",
  "student journalists",
  "campus reporters"
 ],
 "주중": [
  "weekdays",
  "during the week",
  "weekday"
 ],
 "경인지역대학교": [
  "universities in the gyeongin region",
  "gyeongin area universities",
  "universities in incheon and gyeonggi"
 ],
 "창업": [
  "startup",
  "entrepreneurship",
  "starting a business",
  "start up"
 ],
 "호주": [
  "australia"
 ],
 "안산시": [
  "ansan",
  "ansan city",
  "ansan si"
 ],
 "두산연강재단": [
  "doosan yonkang foundation",
  "doosan yeongang foundation",
  "yonkang foundation"
 ],
 "충청남도": [
  "chungcheongnam do",
  "south chungcheong province",
  "chungnam",
  "south chungcheong"
 ],
 "가정폭력": [
  "domestic violence",
  "domestic abuse",
  "family violence"
 ],
 "어깨동무": [
  "eokkaedongmu",
  "eokkae dongmu",
  "shoulder to shoulder"
 ],
 "지식공유": [
  "knowledge sharing",
  "knowledge exchange"
 ],
 "콘텐츠": [
  "content",
  "digital content",
  "media content"
 ],
 "대통령과학장학금": [
  "presidential science scholarship",
  "president science scholarship",
  "presidential science grant"
 ],
 "교육비": [
  "education expenses",
  "educational costs",
  "training fees",
  "education fees"
 ],
 "계약학과": [
  "contract department",
  "industry sponsored degree program",
  "contract based degree program",
  "industry contracted department"
 ],
 "이공계": [
  "stem",
  "science and engineering",
  "science and technology"
 ],
 "등록자": [
  "registrant",
  "enrolled student"
 ],
 "커피쿠폰": [
  "coffee coupon",
  "coffee voucher",
  "coffee gift card"
 ],
 "폐강교과목": [
  "cancelled courses",
  "canceled classes",
  "discontinued courses"
 ],
 "강의실": [
  "classroom",
  "lecture room",
  "lecture hall"
 ],
 "중간시험": [
  "midterm",
  "midterm exam",
  "midterms"
 ],
 "삼성": [
  "samsung"
 ],
 "교육방송": [
  "educational broadcasting",
  "educational television",
  "ebs"
 ],
 "학사": [
  "academic affairs",
  "undergraduate studies",
  "bachelors degree"
 ],
 "예약": [
  "booking",
  "reservation",
  "appointment"
 ],
 "현대자동차": [
  "hyundai motor company",
  "hyundai motor",
  "hyundai",
  "hmc"
 ],
 "연구생": [
  "research student",
  "research trainee",
  "non degree research student"
 ],
 "응시": [
  "taking an exam",
  "sitting an exam",
  "exam application"
 ],
 "전공설계": [
  "major planning",
  "designing a major",
  "major design"
 ],
 "울산연구원": [
  "ulsan research institute",
  "ulsan institute",
  "ulsan development institute"
 ],
 "광산장학회": [
  "gwangsan scholarship foundation",
  "gwangsan scholarship association",
  "gwangsan scholarship"
 ],
 "학습유형검사": [
  "learning style test",
  "learning styles assessment",
  "learning style inventory"
 ],
 "산학협동재단": [
  "korea sanhak foundation",
  "sanhak foundation",
  "industry academic cooperation foundation"
 ],
 "창업휴학": [
  "startup leave",
  "leave of absence for entrepreneurship",
  "entrepreneurial leave"
 ],
 "미래의동반자재단": [
  "partners for the future foundation",
  "partners for the future",
  "pfff"
 ],
 "정보검색대회": [
  "information search contest",
  "information retrieval competition",
  "database search contest"
 ],
 "인턴쉽": [
  "internship",
  "intern program",
  "work placement"
 ],
 "논문": [
  "thesis",
  "dissertation",
  "research paper",
  "academic paper"
 ],
 "입주기업": [
  "tenant companies",
  "resident companies",
  "incubator tenants"
 ],
 "항공우주박물관": [
  "aerospace museum",
  "air and space museum",
  "aviation and space museum",
  "kau aerospace museum"
 ],
 "소식지": [
  "newsletter",
  "bulletin"
 ],
 "지급대상자": [
  "eligible recipients",
  "payment recipients",
  "eligible beneficiaries"
 ],
 "학부재학생": [
  "enrolled undergraduates",
  "current undergraduate students",
  "undergraduate students"
 ],
 "농업인자녀": [
  "children of farmers",
  "students from farming families",
  "farmers children"
 ],
 "지역사회": [
  "local community",
  "surrounding community"
 ],
 "소통방": [
  "discussion room",
  "chat room",
  "communication channel"
 ],
 "국제교류": [
  "international exchange",
  "global exchange",
  "international relations"
 ],
 "기업채용": [
  "corporate recruitment",
  "company hiring",
  "corporate hiring"
 ],
 "워크숍": [
  "workshop",
  "training workshop"
 ],
 "오픈랩": [
  "open lab",
  "lab open house",
  "open laboratory"
 ],
 "연구": [
  "research",
  "academic research"
 ],
 "분할납부": [
  "installment payment",
  "payment plan",
  "pay in installments",
  "tuition installments"
 ],
 "실태조사": [
  "status survey",
  "fact finding survey",
  "survey of current conditions"
 ],
 "울산광역시": [
  "ulsan",
  "ulsan metropolitan city",
  "ulsan city"
 ],
 "우수인재": [
  "outstanding students",
  "top talent",
  "high achievers"
 ],
 "참가학생": [
  "student participants",
  "participating students"
 ],
 "데이터": [
  "data",
  "datasets"
 ],
 "종합소득세": [
  "comprehensive income tax",
  "global income tax",
  "individual income tax"
 ],
 "기획단": [
  "planning team",
  "organizing committee",
  "student planning group"
 ],
 "신용회복": [
  "credit recovery",
  "credit rehabilitation",
  "credit restoration"
 ],
 "변경신청": [
  "change request",
  "application for changes",
  "request a change"
 ],
 "대학혁신": [
  "university innovation",
  "higher education innovation"
 ],
 "심리검사": [
  "psychological test",
  "psychological assessment",
  "psychometric testing"
 ],
 "항공기": [
  "aircraft",
  "airplane",
  "plane"
 ],
 "정전": [
  "power outage",
  "blackout",
  "power interruption"
 ],
 "농어촌희망재단": [
  "rural hope foundation",
  "korea rural hope foundation",
  "hope foundation for farming and fishing communities"
 ],
 "선발자": [
  "selected applicants",
  "successful candidates",
  "selected students"
 ],
 "독립유공자": [
  "independence patriots",
  "independence activists",
  "independence movement veterans"
 ],
 "후손": [
  "descendants",
  "descendants of veterans",
  "posterity"
 ],
 "연기": [
  "postponement",
  "deferral",
  "rescheduling"
 ],
 "인문": [
  "humanities",
  "liberal arts"
 ],
 "교외": [
  "off campus",
  "extramural",
  "outside the university"
 ],
 "한국": [
  "south korea",
  "republic of korea"
 ],
 "스마트폰": [
  "smartphone",
  "mobile phone",
  "cell phone"
 ],
 "학생선발": [
  "student selection",
  "selection of students",
  "student recruitment"
 ],
 "면접": [
  "interview",
  "job interview",
  "admissions interview"
 ],
 "비대면": [
  "remote",
  "virtual",
  "non face to face"
 ],
 "중앙도서관": [
  "central library",
  "main library",
  "university library"
 ],
 "서울시": [
  "seoul",
  "seoul city",
  "seoul metropolitan government"
 ],
 "이수방법": [
  "completion requirements",
  "how to complete",
  "course completion procedure"
 ],
 "선발시험": [
  "selection exam",
  "qualifying exam",
  "screening test"
 ],
 "스피킹": [
  "speaking",
  "oral communication",
  "speaking skills"
 ],
 "발음": [
  "pronunciation",
  "speech sounds"
 ],
 "한국항공대역": [
  "korea aerospace university station",
  "kau station",
  "hanguk hanggongdae station",
  "hwajeon station"
 ],
 "학점인정": [
  "credit recognition",
  "credit transfer",
  "transfer credit",
  "academic credit approval"
 ],
 "참가신청": [
  "event registration",
  "application to participate",
  "sign up"
 ],
 "참여학생": [
  "participating students",
  "student participants"
 ],
 "한국강소기업협회": [
  "korea small giants association",
  "korea small but strong business association",
  "hanguk gangso gieop hyeophoe"
 ],
 "회원사": [
  "member companies",
  "member firms",
  "corporate members"
 ],
 "반값지원": [
  "half price subsidy",
  "50 percent discount",
  "half cost support"
 ],
 "빅데이터": [
  "big data",
  "big data analytics"
 ],
 "시험기간": [
  "exam period",
  "exam week",
  "exam season",
  "examination period"
 ],
 "학업장려": [
  "academic encouragement",
  "study incentives",
  "academic support"
 ],
 "재학생맞춤형고용서비스": [
  "customized employment services for students",
  "personalized career services",
  "tailored job support for enrolled students",
  "customized employment services for current students"
 ],
 "희망사다리": [
  "hope ladder",
  "hope ladder scholarship",
  "huimang sadari"
 ],
 "전자정보": [
  "electronic resources",
  "electronic information",
  "digital resources",
  "e resources"
 ],
 "미니특강": [
  "mini lecture",
  "short special lecture",
  "mini seminar"
 ],
 "국가근로장학생": [
  "national work study student",
  "work study scholarship recipient",
  "government work study student"
 ],
 "항공우주": [
  "aerospace",
  "aviation and space",
  "aeronautics and astronautics"
 ],
 "확정자": [
  "confirmed participants",
  "confirmed candidates"
 ],
 "캐나다": [
  "canada",
  "canadian"
 ],
 "연구인턴십": [
  "research internship",
  "research intern program",
  "lab internship"
 ],
 "엑스포": [
  "expo",
  "exhibition",
  "trade fair"
 ],
 "국가교육위원회": [
  "national education commission",
  "korean national education commission",
  "nec"
 ],
 "올림픽": [
  "olympics",
  "olympic games",
  "olympic"
 ],
 "인천국제공항공사": [
  "incheon international airport corporation",
  "incheon airport corporation",
  "iiac"
 ],
 "축제": [
  "festival",
  "campus festival",
  "fest"
 ],
 "중간강의평가": [
  "midterm course evaluation",
  "mid semester course survey",
  "midterm teaching evaluation"
 ],
 "고양교육지원청": [
  "goyang office of education",
  "goyang education support office",
  "goyang district office of education"
 ],
 "발급": [
  "issuance",
  "certificate issuance"
 ],
 "삼성기부장학금": [
  "samsung donation scholarship",
  "samsung funded scholarship",
  "samsung scholarship"
 ],
 "패스파인더": [
  "pathfinder",
  "path finder"
 ],
 "학부연구생": [
  "undergraduate researcher",
  "undergraduate research assistant",
  "undergraduate research student",
  "undergrad researcher"
 ],
 "금연": [
  "smoking cessation",
  "quit smoking",
  "no smoking",
  "smoke free"
 ],
 "대학안전관리계획": [
  "university safety management plan",
  "campus safety plan"
 ],
 "대학구성원": [
  "university community",
  "campus community",
  "university members"
 ],
 "상해": [
  "injury",
  "personal injury",
  "accidental injury"
 ],
 "희망장학생": [
  "hope scholarship recipient",
  "hope scholar",
  "huimang scholar"
 ],
 "제주특별자치도": [
  "jeju",
  "jeju island",
  "jeju special self governing province",
  "jeju province"
 ],
 "서류접수": [
  "document submission",
  "application submission",
  "receipt of documents"
 ],
 "남학생": [
  "male students",
  "male undergraduates"
 ],
 "일주학술문화재단": [
  "ilju academy and culture foundation",
  "ilju academic and cultural foundation",
  "ilju foundation"
 ],
 "천안시": [
  "cheonan",
  "cheonan city",
  "cheonan si"
 ],
 "글쓰기": [
  "writing",
  "academic writing",
  "essay writing"
 ],
 "편성신고": [
  "reserve unit registration",
  "reserve force assignment report"
 ],
 "영어말하기대회": [
  "english speech contest",
  "english speaking competition",
  "english public speaking contest"
 ],
 "한국해양대학교": [
  "korea maritime and ocean university",
  "korea maritime university",
  "kmou",
  "national korea maritime and ocean university"
 ],
 "표창": [
  "commendation",
  "recognition award",
  "citation of merit"
 ],
 "개설과목": [
  "course offerings",
  "available courses",
  "courses offered",
  "class listings"
 ],
 "융합학부": [
  "school of convergence",
  "division of interdisciplinary studies",
  "school of interdisciplinary studies"
 ],
 "광주시민장학회": [
  "gwangju citizens scholarship foundation",
  "gwangju citizen scholarship association",
  "gwangju civic scholarship"
 ],
 "교환학생": [
  "exchange student",
  "student exchange",
  "exchange program",
  "study abroad"
 ],
 "대사협": [
  "korea university council for social service",
  "kucss",
  "daesahyeop"
 ],
 "방과후": [
  "after school",
  "after class"
 ],
 "전문연구요원": [
  "technical research personnel",
  "professional research personnel",
  "alternative military service researcher"
 ],
 "자격증": [
  "certificate",
  "certification",
  "license",
  "professional qualification"
 ],
 "재일동포": [
  "koreans in japan",
  "zainichi koreans",
  "korean residents in japan"
 ],
 "접수마감": [
  "application deadline",
  "registration deadline",
  "submission deadline",
  "applications close"
 ],
 "사례영상": [
  "case study video",
  "video testimonial",
  "example video"
 ],
 "요구조사": [
  "needs assessment",
  "needs survey",
  "demand survey"
 ],
 "전국대학생": [
  "university students nationwide",
  "college students across korea"
 ],
 "주차장": [
  "parking lot",
  "car park",
  "parking garage"
 ],
 "양성과정": [
  "training program",
  "training course",
  "professional development course"
 ],
 "안전사고": [
  "safety incident",
  "accident",
  "campus accident"
 ],
 "안전": [
  "safety",
  "campus safety"
 ],
 "현장실습생": [
  "field placement student",
  "student intern",
  "practicum student",
  "trainee"
 ],
 "공연": [
  "performance",
  "live show",
  "stage performance"
 ],
 "지원자": [
  "applicant",
  "candidate"
 ],
 "주말": [
  "weekend",
  "weekends"
 ],
 "장기연체자": [
  "long term delinquent borrowers",
  "borrowers with overdue loans",
  "borrowers in long term arrears"
 ],
 "형남진장학재단": [
  "hyeong nam jin scholarship foundation",
  "hyung nam jin scholarship foundation",
  "hyeongnamjin scholarship"
 ],
 "봉사자": [
  "volunteer",
  "community service volunteer"
 ],
 "증원": [
  "additional seats",
  "enrollment cap increase",
  "increased class capacity",
  "extra slots"
 ],
 "성범죄": [
  "sexual offenses",
  "sex crimes",
  "sexual offences"
 ],
 "핵심역량진단": [
  "core competency assessment",
  "core skills assessment",
  "core competencies test"
 ],
 "인천시": [
  "incheon",
  "incheon city",
  "incheon metropolitan city"
 ],
 "연말정산용": [
  "year end tax settlement",
  "year end tax adjustment",
  "tax settlement documents"
 ],
 "비즈니스": [
  "business",
  "commerce"
 ],
 "아시아": [
  "asia",
  "asian"
 ],
 "시행세칙": [
  "implementing regulations",
  "detailed enforcement rules",
  "implementation guidelines"
 ],
 "과의존": [
  "overdependence",
  "excessive reliance",
  "dependency"
 ],
 "대학장학생": [
  "university scholarship recipient",
  "college scholarship student",
  "university scholar"
 ],
 "필기시험": [
  "written exam",
  "written test",
  "written examination"
 ],
 "스트레스": [
  "stress",
  "academic stress",
  "mental stress"
 ],
 "학사사관후보생": [
  "college graduate officer candidate",
  "officer candidate school",
  "ocs candidate"
 ],
 "공학융합학부": [
  "school of interdisciplinary engineering",
  "school of engineering convergence",
  "division of convergence engineering"
 ],
 "정전안내": [
  "power outage notice",
  "scheduled power interruption",
  "blackout notice"
 ],
 "생활비": [
  "living expenses",
  "cost of living",
  "living costs",
  "living allowance"
 ],
 "과학관": [
  "science museum",
  "science center",
  "science building"
 ],
 "졸업앨범": [
  "graduation yearbook",
  "graduation album",
  "yearbook"
 ],
 "웹진": [
  "webzine",
  "online magazine",
  "digital magazine"
 ],
 "부정행위자": [
  "students caught cheating",
  "academic misconduct offenders",
  "exam cheaters"
 ],
 "여름캠프": [
  "summer camp",
  "summer program"
 ],
 "헬스클럽": [
  "gym",
  "fitness center",
  "health club"
 ],
 "사랑드림장학금": [
  "sarang dream scholarship",
  "sarangdream scholarship",
  "love dream scholarship"
 ],
 "문화교류": [
  "cultural exchange",
  "intercultural exchange",
  "cross cultural exchange"
 ],
 "덕양중학교": [
  "deogyang middle school",
  "dukyang middle school"
 ],
 "동계계절학기": [
  "winter session",
  "winter term",
  "winter intersession",
  "winter semester"
 ],
 "삼성그룹": [
  "samsung group",
  "samsung"
 ],
 "채용상담": [
  "recruitment consultation",
  "recruiter meeting",
  "hiring consultation",
  "recruiting session"
 ],
 "협성장학생": [
  "hyupsung scholar",
  "hyeopseong scholarship recipient",
  "hyupsung scholarship student"
 ],
 "직무": [
  "job duties",
  "job role",
  "job function",
  "job description"
 ],
 "청년창업농장학금": [
  "young farmer startup scholarship",
  "young farmer entrepreneurship scholarship",
  "young farmers scholarship"
 ],
 "예비군": [
  "reserve forces",
  "reservists",
  "military reserves",
  "student reservists"
 ],
 "시험": [
  "exam",
  "test",
  "examination"
 ],
 "비타민": [
  "vitamin",
  "vitamins"
 ],
 "한서대": [
  "hanseo university",
  "hanseo",
  "hsu"
 ],
 "거창군": [
  "geochang",
  "geochang county",
  "geochang gun"
 ],
 "지역출신": [
  "students from the region",
  "local students",
  "local origin"
 ],
 "사회봉사단": [
  "community service corps",
  "volunteer corps",
  "student volunteer group"
 ],
 "봄내장학생": [
  "bomnae scholar",
  "bomnae scholarship recipient"
 ],
 "독일": [
  "germany",
  "german"
 ],
 "후보자": [
  "nominee",
  "candidate",
  "shortlisted applicant"
 ],
 "상반기분": [
  "first half of the year",
  "first half payment"
 ],
 "참여팀": [
  "participating teams",
  "team participants"
 ],
 "웰컴키트": [
  "welcome kit",
  "welcome pack",
  "welcome package"
 ],
 "신학기": [
  "new semester",
  "start of semester",
  "new term",
  "back to school"
 ],
 "출판물": [
  "publications",
  "published materials"
 ],
 "이자지원사업": [
  "interest subsidy program",
  "loan interest support",
  "interest assistance program"
 ],
 "해커톤": [
  "hackathon",
  "coding marathon"
 ],
 "화성시인재육성재단": [
  "hwaseong talent development foundation",
  "hwaseong city scholarship foundation",
  "hwaseong human resources development foundation"
 ],
 "미래산업": [
  "future industries",
  "emerging industries",
  "industries of the future"
 ],
 "한국자동차연구원": [
  "korea automotive technology institute",
  "katech",
  "korea automobile research institute"
 ],
 "글로벌리더십": [
  "global leadership",
  "international leadership"
 ],
 "프랑스": [
  "france",
  "french"
 ],
 "진출팀": [
  "qualifying teams",
  "teams advancing",
  "advancing teams"
 ],
 "유네스코": [
  "unesco",
  "united nations educational scientific and cultural organization"
 ],
 "총괄협의회": [
  "coordinating council",
  "general council",
  "steering council"
 ],
 "청년월세": [
  "youth rent assistance",
  "monthly rent for young adults",
  "youth rent subsidy",
  "young adult rent support"
 ],
 "장애": [
  "disability",
  "disabilities",
  "service disruption"
 ],
 "교부안내": [
  "issuance instructions",
  "distribution notice",
  "collection instructions"
 ],
 "합격수기": [
  "success story",
  "successful applicant testimonial",
  "exam success story",
  "admission experience"
 ],
 "선원가족": [
  "seafarers families",
  "families of sailors",
  "seafarer families"
 ],
 "임대": [
  "rental",
  "lease",
  "rent"
 ],
 "주한미국상공회의소": [
  "american chamber of commerce in korea",
  "amcham korea",
  "amcham"
 ],
 "채용조건형": [
  "employment conditional",
  "hiring linked",
  "employment contingent",
  "job guaranteed track"
 ],
 "총회": [
  "general assembly",
  "general meeting",
  "annual general meeting"
 ],
 "빌드업": [
  "build up",
  "buildup"
 ],
 "국제교류처": [
  "office of international affairs",
  "international office",
  "office of international exchange",
  "international relations office"
 ],
 "공개심사": [
  "public review",
  "open evaluation",
  "public defense"
 ],
 "유자녀": [
  "bereaved children",
  "children of deceased parents",
  "surviving children"
 ],
 "홈페이지": [
  "website",
  "homepage",
  "official site"
 ],
 "석성선행장학생": [
  "seokseong good deeds scholarship recipient",
  "suksung good deeds scholar",
  "seokseong volunteer scholarship recipient"
 ],
 "부트캠프사업단": [
  "bootcamp project team",
  "boot camp program office",
  "bootcamp project group"
 ],
 "콜로키움": [
  "colloquium",
  "research colloquium",
  "academic seminar"
 ],
 "직원연수": [
  "staff training",
  "employee training",
  "staff development",
  "staff workshop"
 ],
 "융합전공자": [
  "interdisciplinary major students",
  "convergence majors",
  "students in interdisciplinary programs"
 ],
 "파견학생선발": [
  "outbound student selection",
  "outgoing exchange student selection",
  "study abroad selection"
 ],
 "아이디어톤": [
  "ideathon",
  "idea marathon",
  "idea competition"
 ],
 "기초학습역량": [
  "basic academic skills",
  "foundational learning skills",
  "core study skills"
 ],
 "봄철": [
  "spring",
  "spring season"
 ],
 "국제교류원": [
  "international exchange center",
  "institute of international exchange",
  "center for international affairs",
  "international office"
 ],
 "지역인재": [
  "local talent",
  "regional talent",
  "students from local regions"
 ],
 "일상기술미니특강": [
  "life skills mini lecture",
  "everyday skills workshop",
  "short lecture on practical skills"
 ],
 "공휴일": [
  "public holiday",
  "national holiday",
  "official holiday"
 ],
 "인터넷": [
  "internet",
  "internet access",
  "internet connection"
 ],
 "서울디지털대학교": [
  "seoul digital university",
  "sdu"
 ],
 "휴학신청": [
  "leave of absence application",
  "apply for a leave of absence",
  "leave request",
  "semester leave application"
 ],
 "모집기간": [
  "application period",
  "recruitment period",
  "registration window",
  "application dates"
 ],
 "현대차": [
  "hyundai",
  "hyundai motor",
  "hyundai motor company"
 ],
 "미복학자": [
  "students who have not returned from leave",
  "students who failed to return",
  "non returning students"
 ],
 "강연": [
  "lecture",
  "guest lecture",
  "talk",
  "public lecture"
 ],
 "네트워크": [
  "network",
  "networking"
 ],
 "드림클래스": [
  "dream class",
  "dreamclass",
  "samsung dream class"
 ],
 "미등록자": [
  "unregistered students",
  "students who did not enroll",
  "students with unpaid tuition"
 ],
 "나눔지기": [
  "nanumjigi",
  "nanum jigi",
  "student volunteer mentor"
 ],
 "이수예정자": [
  "students expected to complete",
  "prospective program completers",
  "students nearing completion"
 ],
 "하올제": [
  "haolje",
  "haol festival",
  "haolje festival"
 ],
 "공학인증": [
  "engineering accreditation",
  "engineering program accreditation",
  "abeek"
 ],
 "은평구민": [
  "eunpyeong residents",
  "eunpyeong gu residents",
  "residents of eunpyeong district"
 ],
 "미래에셋": [
  "mirae asset",
  "miraeasset",
  "mirae asset group"
 ],
 "근로": [
  "student employment",
  "work study",
  "student work"
 ],
 "콘테스트": [
  "contest",
  "competition"
 ],
 "정기모집": [
  "regular recruitment",
  "regular application period",
  "regular intake"
 ],
 "당뇨인": [
  "people with diabetes",
  "students with diabetes",
  "diabetics"
 ],
 "여름방학": [
  "summer break",
  "summer vacation",
  "summer holidays"
 ],
 "고양문화재단": [
  "goyang cultural foundation",
  "goyang culture foundation",
  "goyang arts foundation"
 ],
 "할인": [
  "discount",
  "reduced price",
  "price reduction"
 ],
 "해외연수": [
  "overseas training",
  "study abroad",
  "international training",
  "overseas study program"
 ],
 "사회리더": [
  "community leaders",
  "social leaders",
  "leaders in society"
 ],
 "강의동": [
  "lecture building",
  "classroom building",
  "academic building"
 ],
 "산학협력단": [
  "industry academia cooperation foundation",
  "industry university cooperation foundation",
  "industry academia cooperation office",
  "iacf"
 ],
 "심폐소생술": [
  "cpr",
  "cardiopulmonary resuscitation"
 ],
 "행정부서": [
  "administrative office",
  "administrative department",
  "university administration"
 ],
 "방학중": [
  "during the break",
  "during vacation",
  "semester break"
 ],
 "항공예약": [
  "flight booking",
  "airline reservation",
  "air ticket booking"
 ],
 "세아해암학술장학재단": [
  "seah haiam scholarship foundation",
  "seah haeam scholarship foundation",
  "seah academic scholarship foundation"
 ],
 "추첨": [
  "lottery",
  "random draw",
  "raffle",
  "drawing"
 ],
 "이러닝": [
  "e learning",
  "elearning",
  "online learning",
  "online courses"
 ],
 "아산": [
  "asan",
  "asan city"
 ],
 "융자": [
  "loan",
  "financing",
  "loan assistance"
 ],
 "대학원생": [
  "graduate student",
  "grad student",
  "postgraduate student",
  "graduate students"
 ],
 "물류산업진흥재단": [
  "korea logistics industry promotion foundation",
  "logistics industry promotion foundation",
  "klip"
 ],
 "디자인씽킹": [
  "design thinking",
  "human centered design"
 ],
 "고양국제꽃박람회": [
  "international horticulture goyang korea",
  "goyang international flower festival",
  "goyang international flower show",
  "goyang flower expo"
 ],
 "청년기본소득": [
  "youth basic income",
  "basic income for young adults",
  "youth basic income program"
 ],
 "산불조심기간": [
  "wildfire prevention period",
  "forest fire prevention season",
  "wildfire alert period"
 ],
 "수상작": [
  "winning entries",
  "award winning works",
  "prize winning submissions",
  "winning projects"
 ],
 "지원서": [
  "application form",
  "application documents"
 ],
 "양식": [
  "form",
  "template",
  "application template"
 ],
 "복지": [
  "welfare",
  "student welfare",
  "student benefits"
 ],
 "기한연장": [
  "deadline extension",
  "extended deadline",
  "extension of time"
 ],
 "다문화": [
  "multicultural",
  "cultural diversity",
  "multicultural backgrounds"
 ],
 "체력검정": [
  "physical fitness test",
  "fitness assessment",
  "physical fitness exam"
 ],
 "증원계획": [
  "plan to increase enrollment",
  "additional seats plan",
  "class capacity expansion"
 ],
 "복학신청": [
  "return from leave application",
  "application to resume studies",
  "reinstatement request",
  "apply to return to school"
 ],
 "서류제출": [
  "document submission",
  "submit documents",
  "submission of paperwork"
 ],
 "해군": [
  "navy",
  "naval forces",
  "rok navy"
 ],
 "초빙": [
  "faculty recruitment",
  "invited appointment",
  "invitation to teach"
 ],
 "이용교육": [
  "user training",
  "user orientation",
  "how to use workshop"
 ],
 "학사일정": [
  "academic calendar",
  "academic schedule",
  "semester schedule",
  "important academic dates"
 ],
 "국가교육근로": [
  "national educational work study",
  "national work study program",
  "government work study"
 ],
 "교육근로": [
  "educational work study",
  "student work study",
  "campus work study"
 ],
 "참여신청": [
  "registration",
  "apply to participate",
  "participation application",
  "sign up"
 ],
 "사랑드림장학사업": [
  "sarang dream scholarship program",
  "sarangdream scholarship project",
  "love dream scholarship program"
 ],
 "사랑드림": [
  "sarang dream",
  "sarangdream",
  "love dream"
 ],
 "교원자격": [
  "teaching qualification",
  "teacher certification",
  "teaching license"
 ],
 "지역인재추천채용제": [
  "regional talent recommendation recruitment system",
  "regional talent recruitment program",
  "civil service recruitment by regional recommendation"
 ],
 "견습직": [
  "apprentice position",
  "trainee position",
  "apprenticeship"
 ],
 "커리어포럼": [
  "career forum",
  "career development forum",
  "careers forum"
 ],
 "에몬스": [
  "emons",
  "emons furniture"
 ],
 "코칭": [
  "coaching",
  "personal coaching",
  "one on one coaching"
 ],
 "혼잡": [
  "congestion",
  "crowding",
  "traffic congestion"
 ],
 "연구자": [
  "researcher",
  "investigator",
  "scholar"
 ],
 "우수사례": [
  "best practices",
  "success stories",
  "exemplary cases"
 ],
 "컨소시엄": [
  "consortium",
  "consortia"
 ],
 "한마당행사": [
  "community festival",
  "campus festival",
  "hanmadang event"
 ],
 "정부초청": [
  "government invitation",
  "government invited",
  "government sponsored"
 ],
 "경기도고양교육청": [
  "gyeonggi goyang office of education",
  "goyang office of education",
  "goyang district education office"
 ],
 "해외교환": [
  "international exchange",
  "overseas exchange",
  "study abroad exchange"
 ],
 "파견자": [
  "outbound participants",
  "students sent abroad",
  "outgoing students"
 ],
 "익산사랑": [
  "iksan love",
  "love iksan",
  "iksan sarang"
 ],
 "문화체육관광부": [
  "ministry of culture sports and tourism",
  "mcst",
  "korean ministry of culture sports and tourism"
 ],
 "가을학기": [
  "fall semester",
  "autumn semester",
  "fall term",
  "autumn term"
 ],
 "손태희장학재단": [
  "son tae hee scholarship foundation",
  "son tae hui scholarship foundation",
  "sohn tae hee scholarship foundation"
 ],
 "디벨로퍼": [
  "developer",
  "software developer",
  "programmer"
 ],
 "사이버토익": [
  "cyber toeic",
  "online toeic",
  "toeic online course"
 ],
 "화재": [
  "fire",
  "fire incident",
  "campus fire"
 ],
 "밋업": [
  "meetup",
  "meet up",
  "networking event"
 ],
 "인재상": [
  "ideal candidate profile",
  "desired qualities",
  "graduate attributes"
 ],
 "입사생": [
  "dorm residents",
  "dormitory students",
  "residence hall students",
  "incoming residents"
 ],
 "소아": [
  "children",
  "pediatric",
  "paediatric"
 ],
 "산학협력": [
  "industry academia cooperation",
  "university industry collaboration",
  "industry partnerships"
 ],
 "스포츠": [
  "sports",
  "athletics"
 ],
 "학점연계": [
  "credit bearing",
  "for credit",
  "linked to academic credit",
  "credit linked"
 ],
 "개교기념일": [
  "university anniversary",
  "founding anniversary",
  "foundation day",
  "school anniversary"
 ],
 "여름학기": [
  "summer semester",
  "summer term",
  "summer session",
  "summer school"
 ],
 "실습": [
  "practicum",
  "practical training",
  "hands on practice",
  "field training"
 ],
 "시범사업": [
  "pilot project",
  "pilot program",
  "trial program"
 ],
 "세종특별자치시": [
  "sejong",
  "sejong city",
  "sejong special self governing city"
 ],
 "흡연구역": [
  "smoking area",
  "designated smoking area",
  "smoking zone"
 ],
 "석성장학회": [
  "seokseong scholarship foundation",
  "suksung scholarship foundation",
  "seokseong scholarship association"
 ],
 "진로공감": [
  "career empathy",
  "jinro gonggam",
  "career conversations"
 ],
 "페스티벌": [
  "festival",
  "fest"
 ],
 "숏폼": [
  "short form",
  "short video",
  "shorts",
  "short form content"
 ],
 "대한항공": [
  "korean air",
  "korean air lines",
  "kal"
 ],
 "꿈드림": [
  "kkum dream",
  "kkumdream",
  "dream support center"
 ],
 "음악회": [
  "concert",
  "recital",
  "music performance"
 ],
 "사진": [
  "photo",
  "photograph",
  "photography"
 ],
 "강원랜드": [
  "kangwon land",
  "kangwonland",
  "gangwon land"
 ],
 "구미시장학재단": [
  "gumi city scholarship foundation",
  "gumi scholarship foundation",
  "gumi si scholarship foundation"
 ],
 "독서감상문": [
  "book report",
  "book review",
  "reading reflection",
  "book reflection essay"
 ],
 "독서": [
  "reading",
  "book reading"
 ],
 "일정변경": [
  "schedule change",
  "rescheduling",
  "revised schedule",
  "date change"
 ],
 "명랑운동회": [
  "fun sports day",
  "field day",
  "recreational sports festival",
  "team games day"
 ],
 "민주동문회": [
  "democratic alumni association",
  "alumni association for democracy"
 ],
 "장학재단": [
  "scholarship foundation",
  "scholarship fund",
  "scholarship organization"
 ],
 "하반기분": [
  "second half of the year",
  "second half payment"
 ],
 "음주폐해": [
  "alcohol related harm",
  "harmful effects of drinking",
  "risks of alcohol use"
 ],
 "사업설명회": [
  "program information session",
  "project briefing",
  "program orientation",
  "info session"
 ],
 "지역사회기여": [
  "community contribution",
  "community engagement",
  "giving back to the community"
 ],
 "부산진구장학회": [
  "busanjin gu scholarship foundation",
  "busanjin scholarship association",
  "busanjin district scholarship foundation"
 ],
 "모집마감": [
  "application deadline",
  "recruitment deadline",
  "applications close",
  "registration closes"
 ],
 "한국항공우주산업": [
  "korea aerospace industries",
  "kai",
  "korea aerospace industries ltd"
 ],
 "포스터": [
  "poster",
  "event poster",
  "promotional poster"
 ],
 "인문학": [
  "humanities",
  "liberal arts",
  "humanistic studies"
 ],
 "위성시스템": [
  "satellite system",
  "satellite systems",
  "satellite technology"
 ],
 "정보활용학과": [
  "department of information utilization",
  "department of information literacy",
  "information applications department"
 ],
 "장소변경": [
  "venue change",
  "change of location",
  "room change",
  "new venue"
 ],
 "혁신인재장학": [
  "innovation talent scholarship",
  "scholarship for innovative talent",
  "innovation scholarship"
 ],
 "모빌리티": [
  "mobility",
  "transportation",
  "future mobility"
 ],
 "디자인": [
  "design",
  "visual design"
 ],
 "항공우주센터": [
  "aerospace center",
  "air and space center",
  "aeronautics and space center"
 ],
 "혁신융합대학사업": [
  "convergence and open sharing system",
  "coss",
  "innovative convergence university project",
  "innovation sharing university project"
 ],
 "리더십": [
  "leadership",
  "leadership skills"
 ],
 "응모작": [
  "contest entry",
  "competition entry",
  "contest submission",
  "submitted work"
 ],
 "대학가요제": [
  "college song festival",
  "university song contest",
  "campus music festival"
 ],
 "은평구민장학생": [
  "eunpyeong resident scholarship recipient",
  "eunpyeong gu scholar",
  "eunpyeong district scholarship student"
 ],
 "폐강예상과목": [
  "courses at risk of cancellation",
  "tentatively cancelled courses",
  "classes likely to be canceled",
  "potential course cancellations"
 ],
 "리모델링": [
  "remodeling",
  "renovation",
  "refurbishment"
 ],
 "성과공유": [
  "sharing results",
  "outcome sharing",
  "project showcase",
  "sharing achievements"
 ],
 "참여수기": [
  "participant testimonial",
  "participation essay",
  "participant reflection",
  "student experience story"
 ],
 "마약류": [
  "narcotics",
  "controlled substances",
  "illicit drugs"
 ],
 "서버": [
  "server",
  "computer server"
 ],
 "테니스장": [
  "tennis court",
  "tennis courts",
  "tennis facility"
 ],
 "문화관광축제": [
  "culture and tourism festival",
  "cultural tourism festival"
 ],
 "경주시장학회": [
  "gyeongju city scholarship foundation",
  "gyeongju scholarship association",
  "gyeongju scholarship foundation"
 ],
 "동영상": [
  "video",
  "video clip",
  "video recording"
 ],
 "연장안내": [
  "extension notice",
  "deadline extension notice",
  "extension announcement"
 ],
 "취업설계": [
  "career planning",
  "job search planning",
  "employment planning"
 ],
 "공학관": [
  "engineering building",
  "engineering hall",
  "engineering complex"
 ],
 "희망근로지": [
  "preferred work location",
  "preferred work study placement",
  "preferred workplace"
 ],
 "수리심리": [
  "mathematical psychology",
  "math psychology"
 ],
 "노둣돌": [
  "nodutdol",
  "nodutdol program",
  "stepping stone"
 ],
 "법률세미나": [
  "law seminar",
  "legal seminar",
  "legal workshop"
 ],
 "교수": [
  "professor",
  "faculty member",
  "faculty"
 ],
 "재심사": [
  "reassessment",
  "reconsideration",
  "second review",
  "reevaluation"
 ],
 "보안": [
  "security",
  "information security"
 ],
 "고양교육청멘토링": [
  "goyang office of education mentoring",
  "goyang education mentoring program",
  "goyang student mentoring"
 ],
 "중독": [
  "addiction",
  "dependence",
  "substance abuse"
 ],
 "인천광역시": [
  "incheon",
  "incheon metropolitan city",
  "incheon city"
 ],
 "농어촌출신대학생": [
  "college students from rural areas",
  "rural university students",
  "students from farming and fishing communities"
 ],
 "사이버보안": [
  "cybersecurity",
  "cyber security",
  "online security",
  "computer security"
 ],
 "국가우수장학금": [
  "national excellence scholarship",
  "national merit scholarship",
  "national scholarship for outstanding students"
 ],
 "국가유공자": [
  "persons of national merit",
  "national merit recipients",
  "veterans of national merit"
 ],
 "이용시간": [
  "opening hours",
  "operating hours",
  "hours of operation",
  "service hours"
 ]
};
  const key=w=>w.toLowerCase().replace(/[-_]/g,' ').replace(/\s+/g,' ').trim();
  const dict=Object.create(null);
  for(const [ko,words] of Object.entries(labels))for(const w of words)if(!dict[key(w)])dict[key(w)]=ko;
  Object.assign(dict,terms);
  const skip=new Set(('a an the of by and or for if so can i do does did is be are was were has have had will would could you we me my us as to at in from on before with about after until more need into am get howwhat tell what which who why any some please info details look up show find latestnotice notices notice there this that these those than want like should it its s may must take available date dates also long student students university college campus universitys school academic semester term year class classes fordo kau korea aerospaceuniversity opening happen held place taking part join participate participation start starts end ends begin begins go eligiblefor fee process relevant out posted coming new required sign time list day last during announcement announcements befor applying fordo happen happening here another period whether should could going plan').split(' '));
  function match(q){
    const words=q.match(/[a-zA-Z]{2,}/g)||[];
    if(words.length<2 || (q.match(/[가-힣]/g)||[]).length>1)return null;
    const normal=q.replace(/(\d+)(?:st|nd|rd|th)\s+(round|semester|edition)/gi,(_,n,x)=>n+({round:'차',semester:'학기',edition:'회'})[x.toLowerCase()]).replace(/(20\d\d)-([12])(?!\d|[-.])/g,'$1년 $2학기').replace(/\b(?:korea|korean) aerospace university\b/gi,' ');
    const tokens=normal.match(/[A-Za-z0-9가-힣]+/g)||[], low=tokens.map(key);
    const out=[], unknown=[];let translated=0;
    for(let i=0;i<tokens.length;){
      let win='',take=0;
      for(let j=Math.min(7,tokens.length-i);j>0;j--){const t=low.slice(i,i+j).join(' ');const v=dict[t]||dict[t.replace(/ies$/,'y')]||dict[t.replace(/s$/,'')];if(v){win=v;take=j;break;}}
      if(win){translated++;out.push(win);i+=take;continue;}
      const w=tokens[i++]; if(skip.has(key(w)))continue;
      if(/^\d+(?:학기|차|회|년)?$/.test(w)||/^[A-Z][A-Z0-9]{1,15}$/.test(w))out.push(w);
      else if(w.length>2)unknown.push(w);
    }
    if(!translated)return null;
    const useful=out.filter(w=>!/^([0-9]|언제|방법|금액|어디서|자격|제출|서류|마감|신청|일정|필요|등록$|장소|문의|대상|안내|최근|올해|작년|내년|오늘|내일|이번|다음|지금|지원|선발|모집|행사$|프로그램$)/.test(w));
    const topic=w=>!/^(?:언제|어디서|방법|장소|제출서류|일정|마감|신청 마감|자격|금액|문의|신청|기간)$/.test(w);
    const clean=[...new Set([...out.filter(topic), ...unknown.slice(0,3),...out.filter(w=>!topic(w))])].join(' ');
    if(!useful.length&&!unknown.length&&!/(공지|행사|마감 임박|지금 신청)/.test(clean))return null;
    return {query:clean,unknown};
  }
  const api={match};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.KauEnglish=api;
})(typeof window!=='undefined'?window:globalThis);
