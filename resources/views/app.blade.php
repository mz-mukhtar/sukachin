<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="theme-color" content="#f7f8f6">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="apple-touch-icon" href="/icons/icon-192.png">

    <title inertia>{{ $preview['title'] ?? config('app.name', 'Laravel') }}</title>
@isset($preview)
    <meta name="description" content="{{ $preview['description'] }}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="{{ $preview['title'] }}">
    <meta property="og:description" content="{{ $preview['description'] }}">
    <meta property="og:url" content="{{ $preview['url'] }}">
    <meta property="product:price:amount" content="{{ $preview['amount'] }}">
    <meta property="product:price:currency" content="ETB">
@if ($preview['image'])
    <meta property="og:image" content="{{ $preview['image'] }}">
    <meta name="twitter:card" content="summary_large_image">
@endif
@endisset

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
    @inertiaHead
</head>
<body class="min-h-screen antialiased">
    @inertia
</body>
</html>
