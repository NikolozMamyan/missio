<?php

namespace App\Controller;

use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\Validator\ConstraintViolationListInterface;

trait JsonInputTrait
{
    private function input(Request $request): array
    {
        $data = json_decode($request->getContent() ?: '{}', true);
        if (!is_array($data)) {
            throw new BadRequestHttpException('Corps JSON invalide.');
        }
        return $data;
    }

    /** Same shape as API Platform validation errors, so the front handles both alike. */
    private function violations(ConstraintViolationListInterface|array $violations, string $prefix = ''): JsonResponse
    {
        $list = [];
        foreach ($violations as $path => $violation) {
            $list[] = is_string($violation)
                ? ['propertyPath' => $path, 'message' => $violation]
                : ['propertyPath' => $prefix . trim($violation->getPropertyPath(), '[]'), 'message' => $violation->getMessage()];
        }

        return new JsonResponse([
            'title' => 'Validation échouée',
            'detail' => $list[0]['message'] ?? 'Données invalides.',
            'violations' => $list,
        ], 422);
    }
}
