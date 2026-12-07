import type { Difficulty, Equipment, Exercise, MuscleGroup } from '../types';

type Seed = [
  name: string,
  group: MuscleGroup,
  secondary: MuscleGroup[],
  equipment: Equipment,
  difficulty: Difficulty,
  instructions: string[],
  tips?: string,
];

const SEED: Seed[] = [
  // CHEST
  [
    'Barbell Bench Press',
    'Chest',
    ['Triceps', 'Shoulders'],
    'Barbell',
    'Intermediate',
    [
      'Lie flat with eyes under the bar, feet planted and shoulder blades retracted.',
      'Grip slightly wider than shoulder width and unrack with straight arms.',
      'Lower the bar under control to mid-chest, elbows around 45°.',
      'Press back up until arms are locked out without losing shoulder position.',
    ],
    'Keep wrists stacked over elbows at all times.',
  ],
  [
    'Incline Barbell Bench Press',
    'Chest',
    ['Shoulders', 'Triceps'],
    'Barbell',
    'Intermediate',
    [
      'Set bench to 30–40° incline and plant feet firmly.',
      'Grip just outside shoulder width and unrack over the upper chest.',
      'Lower to the upper chest, then drive up and slightly back.',
    ],
  ],
  [
    'Dumbbell Bench Press',
    'Chest',
    ['Triceps', 'Shoulders'],
    'Dumbbell',
    'Beginner',
    [
      'Sit on a flat bench with dumbbells on thighs, then lie back and kick them up.',
      'Hold dumbbells over the chest with palms facing forward.',
      'Lower until upper arms are level with the torso, then press up.',
    ],
  ],
  [
    'Incline Dumbbell Press',
    'Chest',
    ['Shoulders', 'Triceps'],
    'Dumbbell',
    'Beginner',
    [
      'Set the bench to a 30–40° incline.',
      'Press the dumbbells up over the upper chest, keeping wrists neutral.',
      'Lower under control until you feel a stretch across the chest.',
    ],
  ],
  [
    'Cable Chest Fly',
    'Chest',
    ['Shoulders'],
    'Cable',
    'Beginner',
    [
      'Set pulleys above shoulder height and grab a handle in each hand.',
      'Step forward with a slight lean and soft elbows.',
      'Bring hands together in front of the chest, then return slowly.',
    ],
  ],
  [
    'Dips (Chest Bias)',
    'Chest',
    ['Triceps', 'Shoulders'],
    'Bodyweight',
    'Advanced',
    [
      'Grip parallel bars and lift yourself with straight arms.',
      'Lean the torso forward and bend elbows to lower the chest.',
      'Lower until upper arms are roughly parallel to the floor, then press up.',
    ],
    'Stop if you feel shoulder pinching.',
  ],
  [
    'Push-Up',
    'Chest',
    ['Triceps', 'Shoulders', 'Abs'],
    'Bodyweight',
    'Beginner',
    [
      'Place hands slightly wider than shoulders with a rigid plank torso.',
      'Lower the chest toward the floor while keeping elbows at ~45°.',
      'Press back up without letting the hips sag.',
    ],
  ],
  [
    'Machine Chest Press',
    'Chest',
    ['Triceps'],
    'Machine',
    'Beginner',
    [
      'Set the seat so handles align with mid-chest.',
      'Press forward until arms are almost straight.',
      'Return under control without letting the stack slam.',
    ],
  ],

  // BACK
  [
    'Conventional Deadlift',
    'Back',
    ['Hamstrings', 'Glutes', 'Forearms'],
    'Barbell',
    'Advanced',
    [
      'Stand with mid-foot under the bar, shins nearly touching it.',
      'Hinge and grip just outside the knees, then brace the torso.',
      'Push the floor away, keeping the bar against the legs.',
      'Lock out with hips and shoulders rising together, then lower the same path.',
    ],
    'Never round the lower back to finish a rep.',
  ],
  [
    'Barbell Bent-Over Row',
    'Back',
    ['Biceps', 'Forearms'],
    'Barbell',
    'Intermediate',
    [
      'Hinge to about 45° with a flat back and neutral neck.',
      'Row the bar to the lower ribs, leading with the elbows.',
      'Lower under control and repeat without bouncing.',
    ],
  ],
  [
    'Pull-Up',
    'Back',
    ['Biceps', 'Forearms'],
    'Bodyweight',
    'Advanced',
    [
      'Hang from the bar with an overhand grip slightly wider than shoulders.',
      'Pull the chest toward the bar, driving elbows down and back.',
      'Lower to a full hang under control.',
    ],
  ],
  [
    'Lat Pulldown',
    'Back',
    ['Biceps'],
    'Cable',
    'Beginner',
    [
      'Set the thigh pad snugly and grip the bar wider than shoulders.',
      'Pull the bar to the upper chest with a slight lean back.',
      'Control the bar back up to a full stretch.',
    ],
  ],
  [
    'Seated Cable Row',
    'Back',
    ['Biceps', 'Forearms'],
    'Cable',
    'Beginner',
    [
      'Sit tall with a slight knee bend and grab the handle.',
      'Row toward the lower stomach, squeezing shoulder blades together.',
      'Extend arms fully without letting the torso collapse forward.',
    ],
  ],
  [
    'Single-Arm Dumbbell Row',
    'Back',
    ['Biceps'],
    'Dumbbell',
    'Beginner',
    [
      'Brace one hand and knee on a bench, back flat.',
      'Row the dumbbell toward the hip, elbow close to the body.',
      'Lower to a full stretch without rotating the torso.',
    ],
  ],
  [
    'Chest-Supported Row',
    'Back',
    ['Biceps'],
    'Machine',
    'Beginner',
    [
      'Set chest pad height so hands reach the handles.',
      'Row with elbows driving back, chest pinned to the pad.',
      'Lower under control until the shoulder blades protract.',
    ],
  ],
  [
    'T-Bar Row',
    'Back',
    ['Biceps', 'Forearms'],
    'Barbell',
    'Intermediate',
    [
      'Straddle the bar and hinge to a flat-back 45° position.',
      'Row to the chest with elbows tracking close to the body.',
      'Lower slowly to full extension.',
    ],
  ],
  [
    'Straight-Arm Pulldown',
    'Back',
    ['Triceps'],
    'Cable',
    'Beginner',
    [
      'Face the cable with arms extended at chest height.',
      'Sweep the bar down to the thighs with soft elbows.',
      'Return to the start under control, feeling the lats stretch.',
    ],
  ],

  // SHOULDERS
  [
    'Overhead Barbell Press',
    'Shoulders',
    ['Triceps', 'Abs'],
    'Barbell',
    'Intermediate',
    [
      'Hold the bar at shoulder height with forearms vertical.',
      'Brace the core and press overhead, moving the head slightly back.',
      'Finish with the bar over the mid-foot, then lower to the shoulders.',
    ],
  ],
  [
    'Seated Dumbbell Press',
    'Shoulders',
    ['Triceps'],
    'Dumbbell',
    'Beginner',
    [
      'Sit with back support and dumbbells at shoulder height.',
      'Press overhead until arms are straight, wrists neutral.',
      'Lower until elbows drop just below the shoulders.',
    ],
  ],
  [
    'Lateral Raise',
    'Shoulders',
    [],
    'Dumbbell',
    'Beginner',
    [
      'Stand tall with dumbbells at the sides and soft elbows.',
      'Raise out to the sides until arms are parallel to the floor.',
      'Lower slowly, resisting the weight the whole way.',
    ],
    'Lead with the elbows, not the hands.',
  ],
  [
    'Cable Lateral Raise',
    'Shoulders',
    [],
    'Cable',
    'Beginner',
    [
      'Stand side-on to a low pulley holding the handle across the body.',
      'Raise the arm out to shoulder height with a slight elbow bend.',
      'Lower under constant cable tension.',
    ],
  ],
  [
    'Rear Delt Fly',
    'Shoulders',
    ['Back'],
    'Dumbbell',
    'Beginner',
    [
      'Hinge forward with a flat back until the torso is near parallel.',
      'Raise dumbbells out to the sides, leading with the elbows.',
      'Lower slowly without swinging.',
    ],
  ],
  [
    'Face Pull',
    'Shoulders',
    ['Back'],
    'Cable',
    'Beginner',
    [
      'Set a rope at face height and grip with thumbs back.',
      'Pull toward the face, separating the rope and externally rotating.',
      'Return under control keeping tension.',
    ],
  ],
  [
    'Arnold Press',
    'Shoulders',
    ['Triceps'],
    'Dumbbell',
    'Intermediate',
    [
      'Start with dumbbells at chest height, palms facing you.',
      'Rotate the palms outward as you press overhead.',
      'Reverse the rotation on the way down.',
    ],
  ],

  // BICEPS
  [
    'Barbell Curl',
    'Biceps',
    ['Forearms'],
    'Barbell',
    'Beginner',
    [
      'Stand with the bar at arm length, elbows close to the ribs.',
      'Curl the bar without swinging the torso.',
      'Lower under control to full extension.',
    ],
  ],
  [
    'Dumbbell Alternate Curl',
    'Biceps',
    ['Forearms'],
    'Dumbbell',
    'Beginner',
    [
      'Hold dumbbells at the sides with palms facing in.',
      'Curl one arm while rotating the palm up.',
      'Lower and repeat with the other arm.',
    ],
  ],
  [
    'Hammer Curl',
    'Biceps',
    ['Forearms'],
    'Dumbbell',
    'Beginner',
    [
      'Hold dumbbells with a neutral grip.',
      'Curl up keeping the wrists neutral.',
      'Lower slowly to full extension.',
    ],
  ],
  [
    'Incline Dumbbell Curl',
    'Biceps',
    ['Forearms'],
    'Dumbbell',
    'Intermediate',
    [
      'Sit on an incline bench with arms hanging straight down.',
      'Curl without letting the elbows drift forward.',
      'Lower to a deep stretch.',
    ],
  ],
  [
    'Cable Rope Curl',
    'Biceps',
    ['Forearms'],
    'Cable',
    'Beginner',
    [
      'Grip the rope at the low pulley with palms facing in.',
      'Curl while spreading the rope ends apart at the top.',
      'Lower slowly with tension.',
    ],
  ],

  // TRICEPS
  [
    'Close-Grip Bench Press',
    'Triceps',
    ['Chest', 'Shoulders'],
    'Barbell',
    'Intermediate',
    [
      'Grip the bar at shoulder width with elbows tucked.',
      'Lower to the lower chest keeping the elbows close.',
      'Press up while focusing on the triceps.',
    ],
  ],
  [
    'Cable Triceps Pushdown',
    'Triceps',
    [],
    'Cable',
    'Beginner',
    [
      'Stand at a high pulley with elbows pinned to the ribs.',
      'Push the bar or rope down to full extension.',
      'Return only until the forearms are just above parallel.',
    ],
  ],
  [
    'Overhead Cable Extension',
    'Triceps',
    [],
    'Cable',
    'Beginner',
    [
      'Face away from the pulley with the rope behind the head.',
      'Extend the elbows to straighten the arms overhead.',
      'Lower under control to a stretch.',
    ],
  ],
  [
    'Skullcrusher',
    'Triceps',
    [],
    'EZ Bar',
    'Intermediate',
    [
      'Lie on a bench holding the bar over the chest.',
      'Bend the elbows to lower the bar toward the forehead.',
      'Extend the elbows without flaring them outward.',
    ],
  ],
  [
    'Bench Dip',
    'Triceps',
    ['Chest', 'Shoulders'],
    'Bodyweight',
    'Beginner',
    [
      'Place hands on a bench behind you with legs extended.',
      'Bend the elbows to lower the hips toward the floor.',
      'Press back up without letting the elbows flare.',
    ],
  ],

  // FOREARMS
  [
    'Barbell Wrist Curl',
    'Forearms',
    [],
    'Barbell',
    'Beginner',
    [
      'Sit with forearms on the thighs and palms up.',
      'Curl the wrists upward through the full range.',
      'Lower slowly to a deep stretch.',
    ],
  ],
  [
    'Reverse Curl',
    'Forearms',
    ['Biceps'],
    'EZ Bar',
    'Beginner',
    [
      'Grip the bar with palms down.',
      'Curl up while keeping the wrists straight.',
      'Lower under control.',
    ],
  ],
  [
    'Farmer Carry',
    'Forearms',
    ['Abs', 'Full Body'],
    'Dumbbell',
    'Beginner',
    [
      'Hold heavy dumbbells at the sides with a tall posture.',
      'Walk with controlled steps for the target distance or time.',
      'Set the weights down without rounding the back.',
    ],
  ],

  // QUADS
  [
    'Back Squat',
    'Quadriceps',
    ['Glutes', 'Hamstrings', 'Abs'],
    'Barbell',
    'Advanced',
    [
      'Set the bar on the upper back and brace the torso.',
      'Break at the hips and knees, sitting down between the legs.',
      'Descend until thighs reach at least parallel.',
      'Drive up through mid-foot keeping the chest proud.',
    ],
    'Depth before load — always.',
  ],
  [
    'Front Squat',
    'Quadriceps',
    ['Glutes', 'Abs'],
    'Barbell',
    'Advanced',
    [
      'Rack the bar on the front delts with elbows high.',
      'Squat down keeping the torso as upright as possible.',
      'Drive up through the whole foot.',
    ],
  ],
  [
    'Leg Press',
    'Quadriceps',
    ['Glutes'],
    'Machine',
    'Beginner',
    [
      'Seat yourself with the lower back flat against the pad.',
      'Lower the platform until the knees reach about 90°.',
      'Press back up without locking the knees hard.',
    ],
  ],
  [
    'Walking Lunge',
    'Quadriceps',
    ['Glutes', 'Hamstrings'],
    'Dumbbell',
    'Intermediate',
    [
      'Hold dumbbells at the sides and step forward.',
      'Lower until the back knee is near the floor.',
      'Drive through the front foot into the next step.',
    ],
  ],
  [
    'Leg Extension',
    'Quadriceps',
    [],
    'Machine',
    'Beginner',
    [
      'Set the seat so the knees align with the pivot.',
      'Extend the knees without swinging.',
      'Lower slowly to control the stack.',
    ],
  ],
  [
    'Hack Squat',
    'Quadriceps',
    ['Glutes'],
    'Machine',
    'Intermediate',
    [
      'Position shoulders under the pads with feet mid-platform.',
      'Lower under control to a deep knee bend.',
      'Press back up through the whole foot.',
    ],
  ],
  [
    'Bulgarian Split Squat',
    'Quadriceps',
    ['Glutes', 'Hamstrings'],
    'Dumbbell',
    'Advanced',
    [
      'Rest the rear foot on a bench and step the front foot forward.',
      'Lower straight down until the front thigh is near parallel.',
      'Drive up through the front foot.',
    ],
  ],

  // HAMSTRINGS
  [
    'Romanian Deadlift',
    'Hamstrings',
    ['Glutes', 'Back'],
    'Barbell',
    'Intermediate',
    [
      'Stand with the bar at the hips and knees softly bent.',
      'Hinge back, sliding the bar down the legs.',
      'Stop when the hamstrings are fully stretched, then drive the hips forward.',
    ],
  ],
  [
    'Lying Leg Curl',
    'Hamstrings',
    ['Calves'],
    'Machine',
    'Beginner',
    [
      'Lie face down with the pad above the heels.',
      'Curl the heels toward the glutes.',
      'Lower slowly to full extension.',
    ],
  ],
  [
    'Seated Leg Curl',
    'Hamstrings',
    [],
    'Machine',
    'Beginner',
    [
      'Set the lap pad and align the knees with the pivot.',
      'Curl the pad down toward the seat.',
      'Return under control.',
    ],
  ],
  [
    'Nordic Hamstring Curl',
    'Hamstrings',
    ['Glutes'],
    'Bodyweight',
    'Advanced',
    [
      'Kneel with the ankles anchored.',
      'Lower the torso forward as slowly as possible using the hamstrings.',
      'Catch yourself with the hands and push back up.',
    ],
  ],
  [
    'Good Morning',
    'Hamstrings',
    ['Glutes', 'Back'],
    'Barbell',
    'Advanced',
    [
      'Set the bar on the upper back and soften the knees.',
      'Hinge the hips back until the torso is near parallel.',
      'Drive the hips forward to return.',
    ],
  ],

  // GLUTES
  [
    'Barbell Hip Thrust',
    'Glutes',
    ['Hamstrings'],
    'Barbell',
    'Intermediate',
    [
      'Sit with the upper back on a bench and the bar across the hips.',
      'Drive the hips up until the torso is parallel to the floor.',
      'Squeeze the glutes hard, then lower under control.',
    ],
  ],
  [
    'Cable Glute Kickback',
    'Glutes',
    ['Hamstrings'],
    'Cable',
    'Beginner',
    [
      'Attach an ankle strap to a low pulley.',
      'Drive the leg back while keeping the torso still.',
      'Return slowly without letting the leg swing.',
    ],
  ],
  [
    'Hip Abduction Machine',
    'Glutes',
    [],
    'Machine',
    'Beginner',
    [
      'Sit with the pads against the outer thighs.',
      'Push the knees apart to the end range.',
      'Return slowly with control.',
    ],
  ],
  [
    'Sumo Deadlift',
    'Glutes',
    ['Hamstrings', 'Back', 'Quadriceps'],
    'Barbell',
    'Advanced',
    [
      'Set a wide stance with toes slightly out.',
      'Grip inside the legs and pull the chest up to brace.',
      'Drive the floor apart and stand tall, keeping the bar close.',
    ],
  ],
  [
    'Step-Up',
    'Glutes',
    ['Quadriceps', 'Hamstrings'],
    'Dumbbell',
    'Beginner',
    [
      'Place one foot on a box at knee height.',
      'Drive through the front foot to stand on the box.',
      'Lower under control and repeat.',
    ],
  ],

  // CALVES
  [
    'Standing Calf Raise',
    'Calves',
    [],
    'Machine',
    'Beginner',
    [
      'Stand with the balls of the feet on the platform.',
      'Lower the heels into a deep stretch.',
      'Rise onto the toes as high as possible and pause.',
    ],
  ],
  [
    'Seated Calf Raise',
    'Calves',
    [],
    'Machine',
    'Beginner',
    [
      'Sit with the pads on the knees and toes on the platform.',
      'Lower the heels, then press up onto the toes.',
      'Pause at the top of each rep.',
    ],
  ],
  [
    'Single-Leg Calf Raise',
    'Calves',
    [],
    'Bodyweight',
    'Beginner',
    [
      'Stand on one foot on a step with the heel off the edge.',
      'Lower the heel, then rise up onto the toes.',
      'Keep the ankle stable throughout.',
    ],
  ],
  [
    'Donkey Calf Raise',
    'Calves',
    [],
    'Machine',
    'Intermediate',
    [
      'Bend at the hips with the pad on the lower back.',
      'Lower the heels into a stretch, then press up.',
      'Hold the top contraction for one second.',
    ],
  ],

  // ABS
  [
    'Hanging Leg Raise',
    'Abs',
    ['Forearms'],
    'Bodyweight',
    'Advanced',
    [
      'Hang from a bar with the legs straight.',
      'Raise the legs to hip height or higher without swinging.',
      'Lower slowly with control.',
    ],
  ],
  [
    'Cable Crunch',
    'Abs',
    [],
    'Cable',
    'Intermediate',
    [
      'Kneel below a high pulley holding a rope beside the head.',
      'Crunch down by rounding the spine, not by pulling with the arms.',
      'Return to a controlled stretch.',
    ],
  ],
  [
    'Plank',
    'Abs',
    ['Full Body'],
    'Bodyweight',
    'Beginner',
    [
      'Set the elbows under the shoulders with a straight line from head to heels.',
      'Brace the abs and glutes.',
      'Hold for the target time while breathing steadily.',
    ],
  ],
  [
    'Ab Wheel Rollout',
    'Abs',
    ['Shoulders'],
    'Other',
    'Advanced',
    [
      'Kneel with the wheel under the shoulders.',
      'Roll out as far as you can while keeping the lower back flat.',
      'Pull back using the abs to return.',
    ],
  ],
  [
    'Russian Twist',
    'Abs',
    ['Full Body'],
    'Other',
    'Beginner',
    [
      'Sit with knees bent and lean back slightly.',
      'Rotate the torso and touch the weight beside each hip.',
      'Keep the chest up throughout.',
    ],
  ],
  [
    'Dead Bug',
    'Abs',
    ['Full Body'],
    'Bodyweight',
    'Beginner',
    [
      'Lie on your back with arms up and hips and knees at 90°.',
      'Extend the opposite arm and leg while pressing the lower back down.',
      'Return and switch sides.',
    ],
  ],

  // FULL BODY
  [
    'Kettlebell Swing',
    'Full Body',
    ['Glutes', 'Hamstrings', 'Back'],
    'Kettlebell',
    'Intermediate',
    [
      'Stand with the bell a foot in front, hinge and grab it.',
      'Hike the bell back and snap the hips to swing it to chest height.',
      'Let it fall back into the hinge and repeat.',
    ],
  ],
  [
    'Burpee',
    'Full Body',
    ['Chest', 'Quadriceps', 'Abs'],
    'Bodyweight',
    'Intermediate',
    [
      'Squat down and plant the hands on the floor.',
      'Jump the feet back into a plank and perform a push-up.',
      'Jump the feet in and explode up into a jump.',
    ],
  ],
  [
    'Clean and Press',
    'Full Body',
    ['Shoulders', 'Glutes', 'Back'],
    'Barbell',
    'Advanced',
    [
      'Set up like a deadlift with a shoulder-width grip.',
      'Extend explosively and catch the bar on the front delts.',
      'Brace and press overhead, then lower to the shoulders.',
    ],
  ],
  [
    'Thruster',
    'Full Body',
    ['Quadriceps', 'Shoulders'],
    'Barbell',
    'Advanced',
    [
      'Hold the bar in a front rack position.',
      'Squat to parallel and drive up into an overhead press.',
      'Lower to the rack and repeat.',
    ],
  ],
  [
    'Mountain Climber',
    'Full Body',
    ['Abs', 'Quadriceps'],
    'Bodyweight',
    'Beginner',
    [
      'Start in a plank with hands under the shoulders.',
      'Drive one knee toward the chest, then alternate quickly.',
      'Keep the hips low and stable.',
    ],
  ],
];

function slug(name: string): string {
  return (
    'ex_' +
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
  );
}

export function seedExercises(): Exercise[] {
  return SEED.map(([name, group, secondary, equipment, difficulty, instructions, tips]) => ({
    id: slug(name),
    name,
    muscleGroup: group,
    secondary,
    equipment,
    difficulty,
    instructions,
    tips,
    isCustom: false,
    createdAt: '2024-01-01T00:00:00.000Z',
  }));
}

export const EXERCISE_COUNT = SEED.length;
