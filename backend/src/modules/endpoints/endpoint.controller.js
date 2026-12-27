import {
  encryptSecret,
  generateSigningSecret,
  getSecretHint,
} from '../../lib/crypto.js';
import { generateEndpointSlug } from '../../lib/slug.js';
import { createError } from '../../lib/errors.js';
import { Endpoint } from './endpoint.model.js';

function serializeEndpoint(endpoint, publicBaseUrl) {
  const baseUrl = publicBaseUrl.replace(/\/$/, '');
  const sig = endpoint.signatureConfig || {};

  return {
    id: String(endpoint.id ?? endpoint._id),
    name: endpoint.name,
    description: endpoint.description ?? '',
    slug: endpoint.slug,
    webhookUrl: `${baseUrl}/hooks/${endpoint.slug}`,
    isEnabled: endpoint.isEnabled,
    destinationUrl: endpoint.destinationUrl ?? null,
    signatureConfig: {
      enabled: Boolean(sig.enabled),
      headerName: sig.headerName ?? 'x-webhook-signature',
      algorithm: sig.algorithm ?? 'sha256',
      secretHint: sig.secretHint,
    },
    validationRules: endpoint.validationRules ?? [],
    retentionDays: endpoint.retentionDays ?? 30,
    eventCount: endpoint.eventCount ?? 0,
    lastEventAt: endpoint.lastEventAt ?? null,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
  };
}

export function createEndpointController({ env, endpointCache, queues }) {
  // ================= CREATE ENDPOINT =================
  const createEndpoint = async (req, res, next) => {
    try {
      const {
        name,
        description = '',
        destinationUrl = null,
        signatureConfig = {},
        validationRules = [],
        retentionDays = 30,
      } = req.body;

      const slug = generateEndpointSlug();
      const rawSecret = generateSigningSecret();
      const secretEncrypted = encryptSecret(rawSecret, env.SECRET_ENCRYPTION_KEY);
      const secretHint = getSecretHint(rawSecret);

      const endpoint = await Endpoint.create({
        ownerId: req.user.id,
        name: name.trim(),
        description,
        slug,
        isEnabled: true,
        destinationUrl,
        signatureConfig: {
          enabled: Boolean(signatureConfig.enabled),
          headerName: (
            signatureConfig.headerName || 'x-webhook-signature'
          ).toLowerCase(),
          algorithm: 'sha256',
          secretEncrypted,
          secretHint,
        },
        validationRules,
        retentionDays,
        eventCount: 0,
        lastEventAt: null,
      });

      return res.status(201).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(endpoint, env.PUBLIC_BASE_URL),
          secretOnce: rawSecret,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LIST ENDPOINTS =================
  const listEndpoints = async (req, res, next) => {
    try {
      const endpoints = await Endpoint.find({ ownerId: req.user.id })
        .select('-signatureConfig.secretEncrypted')
        .sort({ createdAt: -1 })
        .exec();

      return res.status(200).json({
        success: true,
        data: endpoints.map((ep) => serializeEndpoint(ep, env.PUBLIC_BASE_URL)),
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= GET ENDPOINT =================
  const getEndpoint = async (req, res, next) => {
    try {
      const endpoint = await Endpoint.findOne({
        _id: req.params.endpointId,
        ownerId: req.user.id,
      })
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!endpoint) {
        return next(createError.notFound('Endpoint not found'));
      }

      return res.status(200).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(endpoint, env.PUBLIC_BASE_URL),
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= UPDATE ENDPOINT =================
  const updateEndpoint = async (req, res, next) => {
    try {
      const update = {};
      const {
        name,
        description,
        destinationUrl,
        isEnabled,
        signatureConfig,
        validationRules,
        retentionDays,
      } = req.body;

      if (name !== undefined) update.name = name.trim();
      if (description !== undefined) update.description = description;
      if (destinationUrl !== undefined) update.destinationUrl = destinationUrl;
      if (isEnabled !== undefined) update.isEnabled = isEnabled;
      if (validationRules !== undefined) update.validationRules = validationRules;
      if (retentionDays !== undefined) update.retentionDays = retentionDays;

      if (signatureConfig) {
        if (signatureConfig.enabled !== undefined) {
          update['signatureConfig.enabled'] = signatureConfig.enabled;
        }
        if (signatureConfig.headerName !== undefined) {
          update['signatureConfig.headerName'] =
            signatureConfig.headerName.toLowerCase();
        }
      }

      const updated = await Endpoint.findOneAndUpdate(
        { _id: req.params.endpointId, ownerId: req.user.id },
        { $set: update },
        { new: true, runValidators: true }
      )
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!updated) {
        return next(createError.notFound('Endpoint not found'));
      }

      await endpointCache.invalidateBySlug(updated.slug);

      return res.status(200).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(updated, env.PUBLIC_BASE_URL),
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= TOGGLE ENDPOINT =================
  const toggleEndpoint = async (req, res, next) => {
    try {
      const updated = await Endpoint.findOneAndUpdate(
        { _id: req.params.endpointId, ownerId: req.user.id },
        { $set: { isEnabled: req.body.isEnabled } },
        { new: true, runValidators: true }
      )
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!updated) {
        return next(createError.notFound('Endpoint not found'));
      }

      await endpointCache.invalidateBySlug(updated.slug);

      return res.status(200).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(updated, env.PUBLIC_BASE_URL),
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= ROTATE SECRET =================
  const rotateSecret = async (req, res, next) => {
    try {
      const rawSecret = generateSigningSecret();
      const secretEncrypted = encryptSecret(rawSecret, env.SECRET_ENCRYPTION_KEY);
      const secretHint = getSecretHint(rawSecret);

      const updated = await Endpoint.findOneAndUpdate(
        { _id: req.params.endpointId, ownerId: req.user.id },
        {
          $set: {
            'signatureConfig.secretEncrypted': secretEncrypted,
            'signatureConfig.secretHint': secretHint,
          },
        },
        { new: true, runValidators: true }
      )
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!updated) {
        return next(createError.notFound('Endpoint not found'));
      }

      await endpointCache.invalidateBySlug(updated.slug);

      return res.status(200).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(updated, env.PUBLIC_BASE_URL),
          secretOnce: rawSecret,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= DELETE ENDPOINT =================
  const deleteEndpoint = async (req, res, next) => {
    try {
      const deleted = await Endpoint.findOneAndDelete({
        _id: req.params.endpointId,
        ownerId: req.user.id,
      }).exec();

      if (!deleted) {
        return next(createError.notFound('Endpoint not found'));
      }

      await endpointCache.invalidateBySlug(deleted.slug);

      // Enqueue async cleanup of events, deliveries, and timelines
      if (queues?.enqueueCleanup) {
        try {
          await queues.enqueueCleanup({
            endpointId: String(deleted.id ?? deleted._id),
            ownerId: String(req.user.id),
          });
        } catch {
          // Fail-soft: endpoint is already deleted; TTL indexes still expire data
        }
      }

      return res.status(200).json({
        success: true,
        data: { deleted: true, id: String(deleted.id ?? deleted._id) },
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    createEndpoint,
    listEndpoints,
    getEndpoint,
    updateEndpoint,
    toggleEndpoint,
    rotateSecret,
    deleteEndpoint,
  };
}
