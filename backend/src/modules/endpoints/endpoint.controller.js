import { getEnv } from '../../config/env.js';
import {
  encryptSecret,
  generateSigningSecret,
  getSecretHint,
} from '../../lib/crypto.js';
import { generateEndpointSlug } from '../../lib/slug.js';
import { createError } from '../../lib/errors.js';
import { validateReplayUrl } from '../../lib/ssrfGuard.js';
import { enqueueCleanup } from '../../queues/queues.js';
import { endpointCache } from './endpoint.cache.js';
import { Endpoint } from './endpoint.model.js';

// Ye function DB wale endpoint data ko clean karke frontend/API ko bhejta hai.
// Sensitive cheezein (jaise encrypted secret) bahar nahi bhejta.
function serializeEndpoint(endpoint, publicBaseUrl) {
  // End se extra "/" hata raha hai taaki URL mein "//hooks" na bane
  const baseUrl = publicBaseUrl.replace(/\/$/, '');
  const sig = endpoint.signatureConfig || {};

  return {
    // Agar `id` mile to wo, warna MongoDB ka `_id` string banake bhej do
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
      // Asli secret kabhi return nahi karte, sirf chhota hint dikhate hain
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

// ================= CREATE ENDPOINT =================
export const createEndpoint = async (req, res, next) => {
  const env = getEnv();
    try {
      const {
        name,
        description = '',
        destinationUrl = null,
        signatureConfig = {},
        validationRules = [],
        retentionDays = 30,
      } = req.body;

      const validatedDestinationUrl = destinationUrl
        ? await validateReplayUrl(destinationUrl, {
            allowLocalTargets: env.ALLOW_LOCAL_REPLAY_TARGETS,
          })
        : null;

      // Webhook URL ke liye unique slug bana rahe hain
      const slug = generateEndpointSlug();

      // Naya secret banao -> DB mein sirf encrypted version aur chhota hint save karo.
      // Asli `rawSecret` DB mein save nahi hota.
      const rawSecret = generateSigningSecret();
      const secretEncrypted = encryptSecret(rawSecret, env.SECRET_ENCRYPTION_KEY);
      const secretHint = getSecretHint(rawSecret);

      const endpoint = await Endpoint.create({
        ownerId: req.user.id,
        name: name.trim(),
        description,
        slug,
        isEnabled: true,
        destinationUrl: validatedDestinationUrl,
        signatureConfig: {
          enabled: Boolean(signatureConfig.enabled),
          // Header name ko lowercase kar rahe hain taaki match karne mein problem na ho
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
          // Asli secret sirf isi ek baar dikhaya jaata hai, baad mein wapas nahi milega
          secretOnce: rawSecret,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LIST ENDPOINTS =================
export const listEndpoints = async (req, res, next) => {
  const env = getEnv();
    try {
      // Sirf current user (`req.user.id`) ke endpoints lao.
      // `.select('-...')` se encrypted secret DB query se hi hata dete hain.
      const endpoints = await Endpoint.find({ ownerId: req.user.id })
        .select('-signatureConfig.secretEncrypted')
        .sort({ createdAt: -1 }) // Latest wala sabse upar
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
export const getEndpoint = async (req, res, next) => {
  const env = getEnv();
    try {
      // `_id` ke saath `ownerId` bhi check karte hain taaki koi dusre ka endpoint na dekh sake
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
export const updateEndpoint = async (req, res, next) => {
  const env = getEnv();
    try {
      // Sirf wahi fields `update` mein daal rahe hain jo user bhej sakta hai (extra/galat fields ignore honge)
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
      if (destinationUrl !== undefined) {
        update.destinationUrl = destinationUrl
          ? await validateReplayUrl(destinationUrl, {
              allowLocalTargets: env.ALLOW_LOCAL_REPLAY_TARGETS,
            })
          : null;
      }
      if (isEnabled !== undefined) update.isEnabled = isEnabled;
      if (validationRules !== undefined) update.validationRules = validationRules;
      if (retentionDays !== undefined) update.retentionDays = retentionDays;

      // Dot notation use kar rahe hain taaki `secretEncrypted` aur `secretHint` delete/overwrite na hon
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
        // `new: true` = update ke baad wala data wapas do; `runValidators: true` = schema checks chalao
        { new: true, runValidators: true }
      )
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!updated) {
        return next(createError.notFound('Endpoint not found'));
      }

      // Purana cache clear kar do taaki aane wale webhooks ko naya config mile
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
export const toggleEndpoint = async (req, res, next) => {
  const env = getEnv();
    try {
      // Endpoint ko sirf ON ya OFF karne ke liye simple handler
      const updated = await Endpoint.findOneAndUpdate(
        { _id: req.params.endpointId, ownerId: req.user.id },
        { $set: { isEnabled: req.body.isEnabled } },
        { new: true, runValidators: true }
        // runValidator - > mean update karte wakt bhi schema validations check karo 
      )
        .select('-signatureConfig.secretEncrypted')
        .exec();

      if (!updated) {
        return next(createError.notFound('Endpoint not found'));
      }

      // Cache clear karo taaki ON/OFF turant apply ho jaye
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
export const rotateSecret = async (req, res, next) => {
  const env = getEnv();
    try {
      // Purane secret ki jagah naya secret banao aur encrypt karke save karo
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

      // Cache clear karo taaki purana secret turant invalid ho jaye
      await endpointCache.invalidateBySlug(updated.slug);

      return res.status(200).json({
        success: true,
        data: {
          endpoint: serializeEndpoint(updated, env.PUBLIC_BASE_URL),
          // Naya secret bhi sirf isi ek baar milega
          secretOnce: rawSecret,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= DELETE ENDPOINT =================
export const deleteEndpoint = async (req, res, next) => {
    try {
      const deleted = await Endpoint.findOneAndDelete({
        _id: req.params.endpointId,
        ownerId: req.user.id,
      }).exec();

      if (!deleted) {
        return next(createError.notFound('Endpoint not found'));
      }

      // Cache se hata do taaki delete ke baad webhook requests accept na hon
      await endpointCache.invalidateBySlug(deleted.slug);

      // Enqueue async cleanup of events, deliveries, and timelines
      try {
        await enqueueCleanup({
          endpointId: String(deleted.id ?? deleted._id),
          ownerId: String(req.user.id),
        });
      } catch {
        // Agar queue fail bhi ho jaye to koi baat nahi, TTL indexes purana data apne aap delete kar denge
      }

      return res.status(200).json({
        success: true,
        data: { deleted: true, id: String(deleted.id ?? deleted._id) },
      });
    } catch (error) {
      return next(error);
    }
  };
