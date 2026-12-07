import type { Difficulty, Equipment, Exercise, MuscleGroup } from '../types';
import { write } from '../store';
import { nowISO, uid } from '../utils';

export function createCustomExercise(
  ownerId: string,
  input: {
    name: string;
    muscleGroup: MuscleGroup;
    equipment: Equipment;
    difficulty: Difficulty;
    instructions: string[];
  },
): Exercise {
  const exercise: Exercise = {
    id: uid('ex'),
    name: input.name,
    muscleGroup: input.muscleGroup,
    secondary: [],
    equipment: input.equipment,
    difficulty: input.difficulty,
    instructions: input.instructions.length
      ? input.instructions
      : ['Perform with controlled form through a full range of motion.'],
    isCustom: true,
    ownerId,
    createdAt: nowISO(),
  };
  write((d) => d.exercises.push(exercise));
  return exercise;
}

export function updateCustomExercise(id: string, patch: Partial<Exercise>) {
  write((d) => {
    const ex = d.exercises.find((e) => e.id === id);
    if (ex) Object.assign(ex, patch);
  });
}

export function deleteCustomExercise(id: string, ownerId: string) {
  write((d) => {
    d.exercises = d.exercises.filter((e) => !(e.id === id && e.ownerId === ownerId && e.isCustom));
  });
}
