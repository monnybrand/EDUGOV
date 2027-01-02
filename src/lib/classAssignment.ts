import { ClassConfiguration, Student } from '../types';

export type AssignmentResult = {
  className: string | null;
  reason?: string;
};

export const assignStudentToStream = (
  streamOptions: string[],
  students: Pick<Student, 'classLevel' | 'stream'>[],
  classLevel: string
): string => {
  const streams = Array.from(new Set(streamOptions.map(stream => stream.trim()).filter(Boolean)));
  if (!streams.length) return 'General';

  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  const classStudents = students.filter(student => normalize(student.classLevel) === normalize(classLevel));
  const counts = streams.map(stream => classStudents.filter(student => normalize(student.stream) === normalize(stream)).length);
  const lowestCount = Math.min(...counts);
  const startIndex = classStudents.length % streams.length;

  for (let offset = 0; offset < streams.length; offset += 1) {
    const index = (startIndex + offset) % streams.length;
    if (counts[index] === lowestCount) return streams[index];
  }

  return streams[0];
};

export type StudentPlacementResult = AssignmentResult & { stream: string };

export const assignStudentToPlacement = (
  classes: ClassConfiguration[],
  students: Pick<Student, 'classLevel' | 'stream' | 'gender'>[],
  gender: 'Female' | 'Male',
  streamOptions: string[],
  requestedClass = ''
): StudentPlacementResult => {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  const classOptions = classes.filter(configuration =>
    !requestedClass || normalize(configuration.name) === normalize(requestedClass)
  );
  if (!classOptions.length) {
    if (!requestedClass) return { className: null, stream: '', reason: 'No class is configured.' };
    return {
      className: requestedClass,
      stream: assignStudentToStream(streamOptions, students, requestedClass)
    };
  }

  const candidates = classOptions.flatMap(configuration => {
    const configuredStream = configuration.stream.trim();
    const streams = configuredStream
      ? [configuredStream]
      : Array.from(new Set(streamOptions.map(stream => stream.trim()).filter(Boolean)));
    const eligibleStreams = streams.length ? streams : ['General'];
    return eligibleStreams.map(stream => {
      const enrolled = students.filter(student =>
        normalize(student.classLevel) === normalize(configuration.name)
        && (!configuredStream || normalize(student.stream) === normalize(configuredStream))
      );
      const streamCount = enrolled.filter(student => normalize(student.stream) === normalize(stream)).length;
      const maleCount = enrolled.filter(student => student.gender === 'Male').length;
      const femaleCount = enrolled.filter(student => student.gender === 'Female').length;
      const genderCount = gender === 'Male' ? maleCount : femaleCount;
      const genderLimit = gender === 'Male'
        ? configuration.maleCapacity
        : configuration.femaleCapacity;

      return {
        configuration,
        stream,
        totalCount: enrolled.length,
        streamCount,
        genderCount,
        genderLimit,
        hasCapacity: enrolled.length < configuration.capacity
          && (genderLimit == null || genderCount < genderLimit)
      };
    });
  }).filter(candidate => candidate.hasCapacity);

  if (!candidates.length) {
    return { className: null, stream: '', reason: 'All eligible classes and streams are full.' };
  }

  candidates.sort((left, right) =>
    left.totalCount - right.totalCount
    || left.genderCount - right.genderCount
    || left.streamCount - right.streamCount
    || left.configuration.name.localeCompare(right.configuration.name)
    || left.stream.localeCompare(right.stream)
  );

  const selected = candidates[0];
  return { className: selected.configuration.name, stream: selected.stream };
};

export const assignStudentToClass = (
  classes: ClassConfiguration[],
  students: Student[],
  gender: 'Female' | 'Male',
  stream: string
): AssignmentResult => {
  const eligible = classes.filter(configuration =>
    !configuration.stream ||
    !stream ||
    configuration.stream === stream
  );

  if (!eligible.length) {
    return { className: null, reason: 'No class is configured for this stream.' };
  }

  const ranked = eligible.map(configuration => {
    const enrolled = students.filter(student => student.classLevel === configuration.name);
    const maleCount = enrolled.filter(student => student.gender === 'Male').length;
    const femaleCount = enrolled.filter(student => student.gender === 'Female').length;
    const genderCount = gender === 'Male' ? maleCount : femaleCount;
    const genderLimit = gender === 'Male'
      ? configuration.maleCapacity
      : configuration.femaleCapacity;

    return {
      configuration,
      totalCount: enrolled.length,
      genderCount,
      genderLimit,
      hasCapacity: enrolled.length < configuration.capacity
        && (genderLimit == null || genderCount < genderLimit)
    };
  }).filter(candidate => candidate.hasCapacity);

  if (!ranked.length) {
    return { className: null, reason: 'All eligible classes are full.' };
  }

  ranked.sort((left, right) => {
    if (left.genderCount !== right.genderCount) return left.genderCount - right.genderCount;
    if (left.totalCount !== right.totalCount) return left.totalCount - right.totalCount;
    return left.configuration.name.localeCompare(right.configuration.name);
  });

  return { className: ranked[0].configuration.name };
};
