require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { PrismaClient } = require("@prisma/client");

const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

app.get("/", function(req, res) {
  res.json({ message: "TantiPay API fonctionne" });
});

function auth(req, res, next) {
  const header = req.headers.authorization;
  if (header == null) {
    return res.status(401).json({ error: "Token manquant" });
  }
  const token = header.split(" ")[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    res.status(401).json({ error: "Token invalide" });
  }
}

app.post("/api/auth/register", async function(req, res) {
  try {
    const name = req.body.name;
    const phone = req.body.phone;
    const email = req.body.email;
    const password = req.body.password;
    const hash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { name: name, phone: phone, email: email, passwordHash: hash }
    });
    res.status(201).json({ success: true, userId: user.id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/auth/login", async function(req, res) {
  try {
    const emailOrPhone = req.body.emailOrPhone;
    const password = req.body.password;
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: emailOrPhone }, { phone: emailOrPhone }] }
    });
    if (user == null) {
      return res.status(401).json({ error: "Identifiants incorrects" });
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (valid == false) {
      return res.status(401).json({ error: "Identifiants incorrects" });
    }
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    res.json({ token: token, user: { id: user.id, name: user.name, role: user.role } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/groups", auth, async function(req, res) {
  try {
    const groups = await prisma.group.findMany({
      where: { ownerId: req.user.userId }
    });
    res.json(groups);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/groups", auth, async function(req, res) {
  try {
    const name = req.body.name;
    const cotisation = req.body.cotisation;
    const totalTours = req.body.totalTours;
    const group = await prisma.group.create({
      data: {
        name: name,
        cotisation: Number(cotisation),
        totalTours: Number(totalTours),
        ownerId: req.user.userId
      }
    });
    res.status(201).json(group);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, function() {
  console.log("TantiPay serveur sur port " + PORT);
});app.get("/api/groups/:id/members", auth, async function(req, res) {
  try {
    const members = await prisma.member.findMany({
      where: { groupId: Number(req.params.id) },
      include: { user: true }
    });
    res.json(members);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/groups/:id/members", auth, async function(req, res) {
  try {
    const { name, phone } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ error: "Nom et telephone obligatoires" });
    }
    let user = await prisma.user.findFirst({ where: { phone: phone } });
    if (!user) {
      user = await prisma.user.create({
        data: { name: name, phone: phone, email: phone + "@tantipay.mr", passwordHash: "membre", role: "member" }
      });
    }
    const member = await prisma.member.create({
      data: { groupId: Number(req.params.id), userId: user.id, tourOrder: 1 }
    });
    res.status(201).json({ success: true, member: member });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});