export const CHARACTER_PROGRESSION_STAGES = {
  "lumora-scholar-man":["First Day","Finding Focus","Researcher","Thesis Complete","Lumora Graduate"],
  "lumora-scholar-woman":["First Day","Finding Focus","Researcher","Thesis Complete","Lumora Graduate"],
  "cristiano-ronaldo":["Street Footballer","Training Ground Prospect","League Striker","Golden Boot Winner","Cup Champion"],
  "einstein":["Compass Collector","Light Lab Student","Patent Sketcher","Spacetime Researcher","Field Theory Master"],
  "davinci":["Nature Sketcher","Workshop Apprentice","Anatomy Illustrator","Glider Inventor","Master of Art and Flight"],
  "edison":["Basement Tinkerer","Railway Inventor","Signal Operator","Circuit Builder","Electric Light Pioneer"],
  "gallileo":["Backyard Stargazer","Orbit Student","Motion Researcher","Telescope Astronomer","Sky Surveyor"],
  "lebron-james":["Court Rookie","School League Player","City Champion","Scoring Captain","Court Legend"],
  "lionel-messi":["Street Dribbler","Academy Prospect","League Playmaker","Club Captain","International Champion"],
  "michael-jackson":["Young Vocalist","Disco Dancer","Touring Performer","Glide Specialist","Stage Legend"],
  "tiger-woods":["Putting Rookie","Junior Golfer","Tour Breakthrough","Open Champion","Comeback Legend"],
  "william-shakespeare":["Village Storyteller","Quill Poet","Theatre Playwright","Stage Poet","Collected Works"],
  "marie-curie":["Curious Student","Chemistry Apprentice","Laboratory Researcher","Element Discoverer","Radiochemistry Pioneer"],
  "pythagoras":["Counting Stones","Number Patterns","Triangle Solver","Proof Demonstrator","Geometry Sage"],
  "jk-rowling":["Story Apprentice","Student Writer","Café Manuscript Writer","Fantasy Author","Saga Keeper"],
  "ludwig-van-beethoven":["Young Pianist","Conservatory Student","Concert Pianist","Symphony Composer","Orchestral Maestro"],
  "neil-armstrong":["Model Plane Builder","Test Pilot","Orbital Explorer","Lunar Commander","Moonwalker"],
  "henry-ford":["Watch Tinkerer","Engine Builder","Prototype Engineer","Factory Innovator","Motorworks Master"],
  "michelangelo":["Marble Apprentice","Workshop Sculptor","Sculpture Master","Ceiling Muralist","Dome Architect"],
  "christopher-columbus":["Coastal Sailor","Chart Navigator","Survey Captain","Ocean Surveyor","Atlas Navigator"],
  "elon-musk":["Computer Tinkerer","Startup Engineer","Payment Systems Builder","Rocket Designer","Habitat Pioneer"],
  "bill-gates":["Computer Club Student","Young Programmer","Software Founder","Interface Architect","Computing Mentor"],
};

export const TREE_SKINS = [
  // Internal fallback for legacy sessions. It is intentionally not displayed
  // or purchasable in the Skins page.
  { id:"default", name:"Oak", cost:0, shape:"round", trunk:"#8B6340", canopy:null, desc:"", collection:"legacy", hidden:true },
  { id:"lumora-scholar-man", name:"Lumora Scholar Man", cost:0, shape:"round", trunk:"#63317D", canopy:"#8E4CB0", desc:"Free Lumora student · grow into a graduate", collection:"characters", characterImage:"/Images/Lumora Scholar Man (5) - Lumora Graduate.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["lumora-scholar-man"], finalEvolution:true, alwaysShowCharacter:true },
  { id:"lumora-scholar-woman", name:"Lumora Scholar Woman", cost:0, shape:"round", trunk:"#63317D", canopy:"#8E4CB0", desc:"Free Lumora student · grow into a graduate", collection:"characters", characterImage:"/Images/Lumora Scholar Woman (5) - Lumora Graduate.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["lumora-scholar-woman"], finalEvolution:true, alwaysShowCharacter:true },
  { id:"einstein", name:"Ivo Parallax", cost:1600, shape:"round", trunk:"#6B4A36", canopy:"#B98253", desc:"Field theorist", collection:"characters", characterImage:"/Images/Ivo Parallax (5) - Field Theory Master.webp", progressionStages:CHARACTER_PROGRESSION_STAGES.einstein, finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"gallileo", name:"Orin Skyscope", cost:1700, shape:"round", trunk:"#5F402A", canopy:"#A97A40", desc:"Observational astronomer", collection:"characters", characterImage:"/Images/Orin Skyscope (5) - Sky Surveyor.webp", characterImageScale:1.1, progressionStages:CHARACTER_PROGRESSION_STAGES.gallileo, finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"davinci", name:"Vero Skylathe", cost:1800, shape:"round", trunk:"#6C5137", canopy:"#9A6A32", desc:"Artist and flying-machine inventor", collection:"characters", characterImage:"/Images/Vero Skylathe (5) - Master of Art and Flight.webp", progressionStages:CHARACTER_PROGRESSION_STAGES.davinci, finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"edison", name:"Milo Voltwick", cost:1900, shape:"round", trunk:"#454545", canopy:"#D6A83C", desc:"Electric-light inventor", collection:"characters", characterImage:"/Images/Milo Voltwick (5) - Electric Light Pioneer.webp", progressionStages:CHARACTER_PROGRESSION_STAGES.edison, finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  // Life-stage character collection. Cards showcase the fifth-stage artwork;
  // Focus sessions move through stages one to five minute by minute.
  { id:"lebron-james", name:"Darius Highcourt", cost:2500, shape:"round", trunk:"#5A3624", canopy:"#7E2D2D", desc:"Basketball playmaker", collection:"characters", characterImage:"/Images/Darius Highcourt (5) - Court Legend.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["lebron-james"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"lionel-messi", name:"Mateo Silversole", cost:2500, shape:"round", trunk:"#35567F", canopy:"#71BCEB", desc:"Football dribbling specialist", collection:"characters", characterImage:"/Images/Mateo Silversole (5) - International Champion.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["lionel-messi"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"michael-jackson", name:"Remy Starlilt", cost:2500, shape:"round", trunk:"#36263C", canopy:"#D74A50", desc:"Singer and dancer", collection:"characters", characterImage:"/Images/Remy Starlilt (5) - Stage Legend.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["michael-jackson"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"tiger-woods", name:"Cameron Fairwind", cost:2400, shape:"round", trunk:"#315235", canopy:"#84B45E", desc:"Tournament golfer", collection:"characters", characterImage:"/Images/Cameron Fairwind (5) - Comeback Legend.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["tiger-woods"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"william-shakespeare", name:"Perrin Quillmere", cost:2200, shape:"round", trunk:"#523C2C", canopy:"#A07B54", desc:"Poet and playwright", collection:"characters", characterImage:"/Images/Perrin Quillmere (5) - Collected Works.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["william-shakespeare"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"marie-curie", name:"Alina Glowglass", cost:2300, shape:"round", trunk:"#3D5360", canopy:"#85B9A8", desc:"Radiochemistry researcher", collection:"characters", characterImage:"/Images/Alina Glowglass (5) - Radiochemistry Pioneer.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["marie-curie"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"pythagoras", name:"Timo Triad", cost:2100, shape:"round", trunk:"#6A4C32", canopy:"#C7A15C", desc:"Geometer and teacher", collection:"characters", characterImage:"/Images/Timo Triad (5) - Geometry Sage.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["pythagoras"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"jk-rowling", name:"Mira Inkweaver", cost:2200, shape:"round", trunk:"#4A355F", canopy:"#9F83C7", desc:"Fantasy storyteller", collection:"characters", characterImage:"/Images/Mira Inkweaver (5) - Saga Keeper.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["jk-rowling"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"ludwig-van-beethoven", name:"Oren Chordwell", cost:2300, shape:"round", trunk:"#473C34", canopy:"#A8927C", desc:"Pianist and composer", collection:"characters", characterImage:"/Images/Oren Chordwell (5) - Orchestral Maestro.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["ludwig-van-beethoven"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"neil-armstrong", name:"Rowan Moondrift", cost:2400, shape:"round", trunk:"#31445D", canopy:"#91B7D9", desc:"Test pilot and lunar explorer", collection:"characters", characterImage:"/Images/Rowan Moondrift (5) - Moonwalker.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["neil-armstrong"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"henry-ford", name:"Silas Gearwright", cost:2200, shape:"round", trunk:"#4D4239", canopy:"#8F8A76", desc:"Automotive engineer", collection:"characters", characterImage:"/Images/Silas Gearwright (5) - Motorworks Master.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["henry-ford"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"michelangelo", name:"Nico Stonebloom", cost:2300, shape:"round", trunk:"#6D5642", canopy:"#B99B7B", desc:"Sculptor and architect", collection:"characters", characterImage:"/Images/Nico Stonebloom (5) - Dome Architect.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["michelangelo"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"christopher-columbus", name:"Alden Tidechart", cost:2200, shape:"round", trunk:"#3D5263", canopy:"#7FA9B7", desc:"Maritime navigator", collection:"characters", characterImage:"/Images/Alden Tidechart (5) - Atlas Navigator.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["christopher-columbus"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"elon-musk", name:"Evren Starforge", cost:2600, shape:"round", trunk:"#343B4A", canopy:"#8F9FB7", desc:"Electric transport and rocket engineer", collection:"characters", characterImage:"/Images/Evren Starforge (5) - Habitat Pioneer.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["elon-musk"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"bill-gates", name:"Bram Logicvale", cost:2500, shape:"round", trunk:"#3F5A45", canopy:"#87AF7A", desc:"Personal computing pioneer", collection:"characters", characterImage:"/Images/Bram Logicvale (5) - Computing Mentor.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["bill-gates"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
  { id:"cristiano-ronaldo", name:"Rafael Stormboot", cost:2600, shape:"round", trunk:"#5C292D", canopy:"#B62E36", desc:"Football striker", collection:"characters", characterImage:"/Images/Rafael Stormboot (5) - Cup Champion.webp", progressionStages:CHARACTER_PROGRESSION_STAGES["cristiano-ronaldo"], finalEvolution:true, alwaysShowCharacter:true, isNew:true },
];

export const getCharacterProgressionImage = (skin, stageIndex=0) => {
  const stageName=skin?.progressionStages?.[stageIndex];
  if(!stageName||skin?.blankProgressions)return null;
  return `/Images/${skin.name} (${stageIndex+1}) - ${stageName}.webp`;
};

export const getCharacterCardImage = skin => skin?.characterImage?.replace(/\.webp$/, "-card.webp");
