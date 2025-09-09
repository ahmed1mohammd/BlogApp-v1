// index.js - Assignment 6 (All in one file)

const express = require('express');
const { Sequelize, DataTypes, Model, Op } = require('sequelize');
const app = express();
app.use(express.json());

// DB Connection
const sequelize = new Sequelize('blog_assignment', 'root', '', {
  host: 'localhost',
  port: 3306,
  dialect: 'mysql'
});

// Check DB
sequelize.authenticate()
  .then(() => console.log('✅ Connected to DB'))
  .catch(err => console.error('❌ DB connection error:', err));

// User Model
const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, unique: true, allowNull: false, validate: { isEmail: true } },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      checkPasswordLength(value) {
        if (value.length <= 6) throw new Error("Password must be > 6 characters");
      }
    }
  },
  role: { type: DataTypes.ENUM('user', 'admin'), defaultValue: 'user' }
}, {
  hooks: {
    beforeCreate: (user) => {
      if (user.name.length <= 2) throw new Error("Name must be > 2 characters");
    }
  }
});

// Post Model
class Post extends Model {}
Post.init({
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  title: DataTypes.STRING,
  content: DataTypes.TEXT
}, { sequelize, modelName: 'Post', paranoid: true });

// Comment Model
class Comment extends Model {}
Comment.init({
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  content: DataTypes.TEXT
}, { sequelize, modelName: 'Comment' });

// Associations
User.hasMany(Post);
Post.belongsTo(User);
User.hasMany(Comment);
Post.hasMany(Comment);
Comment.belongsTo(User);
Comment.belongsTo(Post);

// Sync DB
sequelize.sync({ alter: true }).then(() => {
  console.log("✅ DB synced (alter mode)");
});

// User APIs
app.post('/users/signup', async (req, res) => {
  try {
    const exists = await User.findOne({ where: { email: req.body.email } });
    if (exists) return res.status(400).json({ msg: 'Email exists' });
    const user = await User.create(req.body);
    res.json({ msg: 'User added successfully', user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/users/:id', async (req, res) => {
  try {
    const [user, created] = await User.upsert({ id: req.params.id, ...req.body }, { validate: false });
    res.json({ user, created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/users/by-email', async (req, res) => {
  const user = await User.findOne({ where: { email: req.query.email } });
  res.json(user);
});

app.get('/user/:id', async (req, res) => {
  const user = await User.findByPk(req.params.id, { attributes: { exclude: ['role'] } });
  res.json(user);
});

// Post APIs
app.post('/posts', async (req, res) => {
  try {
    const { title, content, UserId } = req.body;
    const user = await User.findByPk(UserId);
    if (!user) return res.status(404).json({ msg: 'User not found' });
    const post = await Post.create({ title, content, UserId });
    res.json({ msg: 'Post created successfully', post });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/posts/:postId', async (req, res) => {
  const post = await Post.findByPk(req.params.postId);
  if (!post) return res.status(404).json({ msg: "Post not found" });
  if (post.UserId !== Number(req.body.UserId))
    return res.status(403).json({ msg: "Not owner" });
  await post.destroy();
  res.json({ msg: 'Post deleted successfully' });
});

app.get('/posts/details', async (req, res) => {
  const posts = await Post.findAll({
    attributes: ['id', 'title'],
    include: [
      { model: User, attributes: ['id', 'name'] },
      { model: Comment, attributes: ['id', 'content'] }
    ]
  });
  res.json(posts);
});

app.get('/posts/comment-count', async (req, res) => {
  const posts = await Post.findAll({
    include: [{ model: Comment, attributes: [] }],
    attributes: ['id', 'title', [sequelize.fn('COUNT', sequelize.col('Comments.id')), 'commentCount']],
    group: ['Post.id']
  });
  res.json(posts);
});

// Comment APIs
app.post('/comments', async (req, res) => {
  try {
    let comments;
    if (Array.isArray(req.body)) {
      comments = await Comment.bulkCreate(req.body);
    } else {
      comments = await Comment.create(req.body);
    }
    res.json({ msg: 'Comment(s) created successfully', comments });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/comments/:commentId', async (req, res) => {
  const comment = await Comment.findByPk(req.params.commentId);
  if (!comment) return res.status(404).json({ msg: 'Comment not found' });
  if (comment.UserId !== Number(req.body.UserId)) return res.status(403).json({ msg: "Not owner" });
  comment.content = req.body.content;
  await comment.save();
  res.json({ msg: 'Comment updated successfully', comment });
});

app.post('/comments/find-or-create', async (req, res) => {
  const [comment, created] = await Comment.findOrCreate({ where: req.body });
  res.json({ msg: created ? 'Comment created' : 'Comment found', comment });
});

app.get('/comments/search', async (req, res) => {
  const { rows, count } = await Comment.findAndCountAll({
    where: { content: { [Op.like]: `%${req.query.word}%` } }
  });
  res.json({ msg: 'Search completed', count, rows });
});

app.get('/comments/newest/:postId', async (req, res) => {
  const comments = await Comment.findAll({
    where: { PostId: req.params.postId },
    order: [['createdAt', 'DESC']],
    limit: 3
  });
  res.json({ msg: 'Newest comments retrieved', comments });
});

app.get('/comments/details/:id', async (req, res) => {
  const comment = await Comment.findByPk(req.params.id, {
    include: [User, Post]
  });
  res.json({ msg: 'Comment details fetched', comment });
});

// Start Server
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
