<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** A message the site admin wrote, to one owner, by name. */
class AdminMessageMail extends Mailable
{
    public function __construct(public readonly string $person, public readonly string $title, public readonly string $body) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->title);
    }

    public function content(): Content
    {
        return new Content(text: 'mail.admin-message');
    }
}
