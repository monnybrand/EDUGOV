DROP INDEX IF EXISTS idx_school_records_collection;
ALTER TABLE school_records RENAME TO school_records_legacy;

CREATE TABLE school_records (
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  collection TEXT NOT NULL CHECK (collection IN (
    'students', 'staff', 'feeStructure', 'invoices', 'transactions',
    'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar',
    'libraryBooks', 'libraryLoans', 'users', 'notifications', 'auditLogs'
  )),
  record_id TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (school_id, collection, record_id)
);

INSERT INTO school_records (school_id, collection, record_id, payload_json, created_at, updated_at)
SELECT school_id, collection, record_id, payload_json, created_at, updated_at
FROM school_records_legacy;

DROP TABLE school_records_legacy;
CREATE INDEX idx_school_records_collection ON school_records(school_id, collection);
