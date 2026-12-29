// Seeds a local development database with one admin user, one team and one
// department, and writes a login token to certificates/dev-token.txt
// (that folder is gitignored).
//
// Run with: npm run seed:dev
// Refuses to run unless MONGO points at localhost, so it cannot touch a shared database.

import dotenv from "dotenv";
dotenv.config();
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { UserModel } from "../models/user";
import { TeamModel } from "../models/team";
import { DepartmentModel } from "../models/departments";

const DEV_USERNAME = "devadmin";
const DEV_WORK_ID = "0000001";
const TEAM_NAME = "Dev Team";
const DEPARTMENT_NAME = "Dev Department";

async function main() {
  const mongoUrl = process.env.MONGO ?? "";
  if (!/\/\/(localhost|127\.0\.0\.1)[:/]/.test(mongoUrl) && !/@(localhost|127\.0\.0\.1)[:/]/.test(mongoUrl)) {
    throw new Error("Refusing to seed: MONGO does not point at localhost.");
  }

  await mongoose.connect(mongoUrl);

  const team = await TeamModel.findOneAndUpdate(
    { name: TEAM_NAME },
    {
      $setOnInsert: {
        name: TEAM_NAME,
        type: "web",
        permitTaskAssign: true,
        isVisibleValue: true,
        display: { active: true },
        members: [],
        tables: [],
      },
    },
    { upsert: true, new: true },
  );

  const user = await UserModel.findOneAndUpdate(
    { username: DEV_USERNAME },
    {
      $setOnInsert: {
        username: DEV_USERNAME,
        workId: DEV_WORK_ID,
        role: "admin",
        vacationGroup: "everyweeks",
        vacationGroupIndex: 0,
        isonCall: false,
        isManager: false,
        isMonitor: false,
        archive: [],
        activeDates: [],
        teamViewPermissions: [team._id],
      },
    },
    { upsert: true, new: true },
  );

  await TeamModel.updateOne({ _id: team._id }, { $addToSet: { members: user._id } });

  await DepartmentModel.findOneAndUpdate(
    { name: DEPARTMENT_NAME },
    {
      $setOnInsert: {
        name: DEPARTMENT_NAME,
        subject: "dev",
        section: "dev",
        color: "#ccccff",
        users: [user._id],
        teams: [team._id],
      },
    },
    { upsert: true, new: true },
  );

  const token = jwt.sign(user.toObject(), process.env.JWT_SECRET ?? "", {
    expiresIn: "365d",
  });
  const tokenPath = path.join(__dirname, "..", "certificates", "dev-token.txt");
  fs.writeFileSync(tokenPath, token);

  console.log(`Seeded local DB: user "${DEV_USERNAME}" (admin), team "${TEAM_NAME}", department "${DEPARTMENT_NAME}".`);
  console.log(`Login token written to ${tokenPath}`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
