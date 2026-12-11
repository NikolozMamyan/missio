<?php

namespace App\EventListener;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Read-only requests release the PHP session lock once the firewall has loaded the user,
 * so the front's parallel GET calls are not served one after the other.
 */
#[AsEventListener(event: KernelEvents::REQUEST, priority: 0)]
final class SessionReleaseListener
{
    public function __invoke(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || !$request->isMethodSafe() || !$request->hasSession(true)) {
            return;
        }
        $session = $request->getSession();
        if ($session->isStarted()) {
            $session->save();
        }
    }
}
