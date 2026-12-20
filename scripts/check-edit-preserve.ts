/**
 * File-keep rules for homework and material edits.
 * Does not need Postgres: these helpers only decide the next URL.
 */
import assert from "node:assert/strict";
import {
  homeworkFileUrlAfterEdit,
  materialFileUrlAfterEdit,
  resolveHomeworkAttachment,
} from "../src/lib/uploads";

const teacherFile = "/api/uploads/teacher/171-abcd-worksheet.pdf";
const replacement = "/api/uploads/teacher/172-efgh-new.pdf";
const legacyDescription = `Прочитай главу.\nФайл: ${teacherFile}`;

assert.equal(
  homeworkFileUrlAfterEdit("", "Прочитай главу.", teacherFile),
  teacherFile,
  "empty upload keeps Homework.fileUrl",
);

assert.equal(
  homeworkFileUrlAfterEdit(replacement, "Прочитай главу.", teacherFile),
  replacement,
  "new upload replaces Homework.fileUrl",
);

assert.equal(
  homeworkFileUrlAfterEdit("", legacyDescription, null),
  teacherFile,
  "legacy description path is kept when the file field is empty",
);

assert.equal(
  resolveHomeworkAttachment("Новый комментарий", teacherFile).fileUrl,
  teacherFile,
  "edited description still exposes the stored teacher file",
);

assert.equal(
  materialFileUrlAfterEdit("", "", teacherFile),
  teacherFile,
  "empty material edit keeps the stored file",
);

assert.equal(
  materialFileUrlAfterEdit(replacement, "", teacherFile),
  replacement,
  "new material upload replaces the stored file",
);

assert.equal(
  materialFileUrlAfterEdit("", "https://example.com/notes", teacherFile),
  "https://example.com/notes",
  "a new link replaces the stored material URL",
);

assert.equal(
  materialFileUrlAfterEdit("", "", null),
  null,
  "material without a file stays without a file",
);

console.log("check-edit-preserve: ok");
