<?php
/** Template partial: exercises PHP inside markup and class attributes. */
$active = $active ?? 'home';
$items = ['home' => 'Home', 'blog' => 'Blog', 'contact' => 'Contact'];
?>
<nav class="navbar navbar-expand-md bg-body-tertiary">
  <div class="container-fluid">
    <a class="navbar-brand" href="/"><?= htmlspecialchars($siteName) ?></a>
    <ul class="navbar-nav">
      <?php foreach ($items as $key => $label): ?>
        <li class="nav-item">
          <a class="nav-link <?= $key === $active ? 'active' : '' ?>" href="/<?= $key ?>"><?= $label ?></a>
        </li>
      <?php endforeach; ?>
    </ul>
    <?php if ($user->isLoggedIn()): ?>
      <span class="navbar-text ms-auto">Hi, <?= $user->name ?></span>
    <?php else: ?>
      <a class="btn btn-sm btn-outline-primary ms-auto" href="/login">Log in</a>
    <?php endif; ?>
  </div>
</nav>
<div class="alert alert-<?= $flashType ?> mt-3"><?= $flash ?></div>
